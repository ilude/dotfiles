#!/usr/bin/env python
"""Run one named case from the pinned synthetic Onboard suite on personal T3."""
import argparse
import json
import os
import runpy
import sqlite3
import sys
import tempfile
import time
from pathlib import Path

SUITE_SHA256 = '42317b9ba10870fc106b323dcfc83176eb2ef76e8a97a9e63c57381ea7f92e7c'


def save(path, result):
    with tempfile.NamedTemporaryFile(
        mode='w', encoding='utf-8', dir=path.parent, delete=False
    ) as output:
        pending = Path(output.name)
        json.dump(result, output)
        output.write('\n')
    pending.replace(path)


def choose(worker, arms, probe=False):
    routes = worker.subs() + worker.free()
    chosen = []
    for arm in arms:
        if not probe and arm['effort'] != 'default':
            raise ValueError('personal worker adapter does not verify custom effort')
        matches = [r for r in routes if (r.kind, r.model) == (arm['provider'], arm['model'])]
        if len(matches) != 1:
            raise ValueError(
                f"{arm['id']}: expected one configured or verified free route, found {len(matches)}"
            )
        chosen.append((arm, matches[0]))
    return chosen


def claude_chat(http, endpoint, model, row):
    def request(url, *, key, body):
        if url != endpoint or body.get('model') != model:
            return http(url, key=key, body=body)
        reply = http(url, key=key, body=body)
        if not isinstance(reply, dict):
            return reply
        choices = reply.get('choices')
        first = choices[0] if isinstance(choices, list) and len(choices) == 1 else None
        finish = first.get('finish_reason') if isinstance(first, dict) else None
        message = first.get('message') if isinstance(first, dict) else None
        text = message.get('content') if isinstance(message, dict) else None
        usage = reply.get('usage')
        tokens = usage.get('completion_tokens') if isinstance(usage, dict) else None
        row.update(api_error=bool(reply.get('error')),
                   choice_count=len(choices) if isinstance(choices, list) else None,
                   finish_reason=(
                       finish if finish in (None, 'stop', 'length', 'tool_calls', 'content_filter')
                       else 'other'
                   ),
                   text_chars=len(text) if isinstance(text, str) else None,
                   completion_tokens=tokens if type(tokens) is int else None)
        return reply
    return request


def probe_effort(p, worker, route, level, effort, article, row):
    with worker.call_attempt(route, 'eval', level == 1, p['ONBOARD'], 'manual_eval'):
        probe_effort_response(p, worker, route, effort, article, row)


def probe_effort_response(p, worker, route, effort, article, row):
    endpoint = p['PROXY'].rsplit('/', 2)[0] + '/responses'
    prompt, payload = p['task_input'](p['ONBOARD'], article)
    body = {'model': f'{route.model}({effort})', 'instructions': prompt, 'input': payload,
            'max_output_tokens': 2048, 'store': False, 'stream': False}
    reply = worker.http(endpoint, key=worker.cfg['cliproxy_key'], body=body)
    if not isinstance(reply, dict) or reply.get('model') != route.response_model:
        raise p['Failed']('route_identity_mismatch')
    reasoning = reply.get('reasoning')
    usage = reply.get('usage')
    details = usage.get('output_tokens_details') if isinstance(usage, dict) else None
    reported = reasoning.get('effort') if isinstance(reasoning, dict) else None
    tokens = details.get('reasoning_tokens') if isinstance(details, dict) else None
    row.update(response_model=reply['model'], requested_effort=effort,
               reported_effort=(
                   reported
                   if reported in ('minimal', 'low', 'medium', 'high', 'xhigh', 'none', 'auto')
                   else None
               ),
               reasoning_tokens=tokens if type(tokens) is int and tokens >= 0 else None,
               effort_evidence='proxy_response', status='unverified_effort')
    output = reply.get('output')
    if reply.get('status') != 'completed' or not isinstance(output, list):
        return
    if any(not isinstance(item, dict) or item.get('type') not in ('message', 'reasoning')
           for item in output):
        return
    texts = [
        c['text'] for item in output if item.get('type') == 'message'
        for c in (item.get('content') or [])
        if isinstance(c, dict) and c.get('type') == 'output_text' and isinstance(c.get('text'), str)
    ]
    if len(texts) == 1:
        row['output'] = p['summary_output'](texts[0])


def record_screen(worker, task, api, arms, seen, case_id):
    """Import reviewed synthetic evidence, never production qualification or output text."""
    routes = {route.id: route for route in worker.free()}
    now = worker.clock()
    hints = []
    for arm_id, arm in arms.items():
        if arm['provider'] == 'subscription':
            continue
        row = seen.get((case_id, arm_id))
        if not row or row.get('status') == 'interrupted':
            raise ValueError('screen has not finished')
        route = routes.get(row.get('route'))
        if (not route or arm['effort'] != 'default'
                or route.kind != arm['provider'] or route.model != arm['model']
                or any(row.get(k) != arm[k] for k in ('provider', 'model', 'effort'))
                or row.get('task_identity') != worker.identity(route, task)):
            raise ValueError(f'{arm_id}: missing or changed task/route identity')
        observed = row.get('observed_at')
        latency = row.get('latency_ms')
        if (type(observed) not in (float, int)
                or not 0 <= now - observed <= worker.policy['evidence_max_age_seconds']):
            raise ValueError(f'{arm_id}: missing or stale observation')
        if type(latency) is not int or latency < 0:
            raise ValueError(f'{arm_id}: no measured call')
        status = api['hard_check'](row, arm)
        if (status == 'needs_review'
                and row.get('rubric_verdict') in ('pass', 'incomplete', 'unsupported')):
            verdict = row['rubric_verdict']
        elif status in ('rate_limited', 'unavailable'):
            verdict = 'unavailable'
        elif status == 'invalid_output':
            verdict = 'incomplete'
        else:
            raise ValueError(f'{arm_id}: requires a reviewed result')
        hints.append((route, verdict, latency, observed))
    if not hints:
        raise ValueError('no free results to record')
    for route, verdict, latency, observed in hints:
        worker.record_screen(route, task, verdict, latency, observed_at=observed)
    return {'case': case_id, 'status': 'reviewed', 'hints': len(hints), 'attempts': 0}


def run(args, api, suite, matrix, case, journal, home):
    import fcntl
    state = home / '.local/state/personal-models'
    with (state / 'worker.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args.journal.exists():
            journal = api['read'](args.journal)
        arms, _, seen = api['paired'](suite, matrix, journal)
        if not args.record_screen and any(key[0] == case['id'] for key in seen):
            raise ValueError(
                'case has already started; inspect its journal before planning a fresh comparison'
            )
        worker_dir = home / '.local/bin'
        sys.path.insert(0, str(worker_dir))
        try:
            p = runpy.run_path(str(worker_dir / 'personal-models'), run_name='personal_eval_worker')
        finally:
            sys.path.remove(str(worker_dir))
        if p['SUMMARY_PROMPT'] != suite['prompt']:
            raise ValueError('installed worker prompt differs from the frozen suite')
        cfg = p['load_config'](home / '.config/personal-models/config.json')
        with sqlite3.connect(state / 'worker.sqlite3', isolation_level=None) as db:
            worker = p['Worker'](db, cfg)
            if args.record_screen:
                if args.probe_effort or args.split != 'screen':
                    raise ValueError('only default-effort screen evidence can inform ranking')
                db.execute('BEGIN IMMEDIATE')
                return record_screen(worker, p['ONBOARD'], api, arms, seen, case['id'])
            worker.refresh_quota()
            group = next(g for g in matrix['groups'] if g['case'] == case['id'])
            by_id = {arm['id']: arm for arm in matrix['arms']}
            chosen = choose(worker, [by_id[id_] for id_ in group['calls']], probe=args.probe_effort)
            if not any(worker.capacity(route, 'eval')[0] for _, route in chosen):
                return {'case': case['id'], 'status': 'deferred_quota'}
            attempts = 0
            for arm, route in chosen:
                level, _, reason = worker.capacity(route, 'eval')
                row = {'case': case['id'], 'arm': arm['id'], 'status': 'interrupted',
                       'provider': arm['provider'], 'model': arm['model'], 'effort': arm['effort'],
                       'route': route.id}
                journal['observations'].append(row)
                if not level:
                    row.update(status='rate_limited', reason=reason)
                    save(args.journal, journal)
                    continue
                if not route.bucket:
                    row.update(
                        task_identity=worker.identity(route, p['ONBOARD']),
                        observed_at=worker.clock(),
                    )
                save(args.journal, journal)
                attempts += 1
                start = time.monotonic()
                try:
                    if args.probe_effort:
                        probe_effort(p, worker, route, level, arm['effort'], case['source'], row)
                    else:
                        http = worker.http
                        if (route.kind == 'subscription'
                                and route.model in ('claude-haiku-5-5', 'claude-sonnet-5-5')):
                            worker.http = claude_chat(http, p['PROXY'], route.model, row)
                        try:
                            row['output'] = worker.invoke(
                                route, case['source'], 'eval', level == 1, p['ONBOARD'],
                                source='manual_eval',
                            )
                            row['status'] = 'ok'
                        finally:
                            worker.http = http
                except p['Failed'] as exc:
                    if args.probe_effort:
                        worker.note_rate_limit(route, exc)
                    reason = str(exc)
                    row['status'] = (
                        'rate_limited' if reason == 'http_rate_limited' else
                        'invalid_output' if reason in p['QUALITY_FAILURE'] else 'unavailable'
                    )
                    row['reason'] = reason
                row['latency_ms'] = round(1000 * (time.monotonic() - start))
                save(args.journal, journal)
            return {'case': case['id'], 'status': 'recorded', 'attempts': attempts}


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('suite')
    parser.add_argument('arms')
    parser.add_argument('journal', type=Path)
    parser.add_argument('case')
    parser.add_argument('--split', choices=('screen', 'heldout'), default='screen')
    parser.add_argument(
        '--probe-effort', action='store_true',
        help='probe Luna low/high via Responses; no qualification',
    )
    parser.add_argument(
        '--record-screen', action='store_true',
        help='record reviewed free-route hints from this screen journal without making calls',
    )
    args = parser.parse_args(argv)
    try:
        api = runpy.run_path(str(Path(__file__).with_name('model-eval.py')))
        suite = api['read'](args.suite)
        if api['digest'](suite) != SUITE_SHA256:
            raise ValueError('only the reviewed synthetic Onboard suite can be sent')
        # Full order only; actual provider sends are separately checked against live budgets.
        arms = api['read'](args.arms)
        matrix = api['plan'](suite, arms, args.split, 15, 45)
        if args.probe_effort and (args.split != 'screen' or
                {(a['provider'], a['model'], a['effort']) for a in arms} != {
                    ('subscription', 'gpt-6-luna', 'low'), ('subscription', 'gpt-6-luna', 'high')}):
            raise ValueError('effort probe is fixed to the synthetic screen and Luna low/high')
        case, = (c for c in suite['cases'] if c['id'] == args.case and c['split'] == args.split)
        os.umask(0o077)
        journal = {'matrix_sha256': matrix['matrix_sha256'], 'observations': []}
        print(json.dumps(run(args, api, suite, matrix, case, journal, Path.home())))
    except (OSError, ValueError, TypeError, KeyError, sqlite3.Error) as exc:
        print(f'Personal model evaluation: {exc}', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
