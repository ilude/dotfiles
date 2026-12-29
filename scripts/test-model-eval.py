#!/usr/bin/env python
"""Offline verification for model evaluation and provider boundaries."""
import runpy
import unittest
from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace

SCRIPTS = Path(__file__).resolve().parent
PILOT = SCRIPTS.parent / '.specs/model-effort-qualification'
MATRIX = runpy.run_path(str(SCRIPTS / 'model-eval.py'))
PERSONAL = runpy.run_path(str(SCRIPTS / 'model-eval-personal.py'))
FREE = runpy.run_path(str(SCRIPTS / 'model-eval-freellmapi.py'))
SUITE = MATRIX['read'](PILOT / 'onboard-pilot.json')


class Evaluation(unittest.TestCase):
    def test_complete_cases_and_blind_review_for_two_to_six_arms(self):
        self.assertEqual(MATRIX['digest'](SUITE), PERSONAL['SUITE_SHA256'])
        for count in range(2, 7):
            arms = [
                {'id': str(i), 'provider': 'test', 'model': str(i), 'effort': 'default'}
                for i in range(count)
            ]
            matrix = MATRIX['plan'](SUITE, arms, 'screen', 15, count)
            no_budget = MATRIX['plan'](SUITE, arms, 'screen', 15, 0)
            self.assertEqual(matrix['matrix_sha256'], no_budget['matrix_sha256'])
            self.assertEqual([g['state'] for g in matrix['groups']], ['ready', 'deferred_budget'])
            observations = [{'case': 'ferry', 'arm': a['id'], 'provider': a['provider'],
                             'model': a['model'], 'effort': a['effort'], 'status': 'ok',
                             'output': {'summary': 'Synthetic answer.'}} for a in arms]
            receipt = {'matrix_sha256': matrix['matrix_sha256'], 'observations': observations}
            a = MATRIX['judge'](SUITE, matrix, receipt, 'ferry', False)
            b = MATRIX['judge'](SUITE, matrix, receipt, 'ferry', True)
            self.assertEqual(a['local_mapping'], b['local_mapping'])
            self.assertNotIn('local_mapping', a['request'])
            self.assertEqual(
                a['request']['state']['answers'], b['request']['state']['answers'][::-1]
            )
            observations[0]['effort'] = 'high'
            score = MATRIX['report'](SUITE, matrix, receipt)['arms']['0']['counts']
            self.assertEqual(score, {'unverified_configuration': 1, 'not_run': 1})
            observations.append(observations[0])
            with self.assertRaisesRegex(ValueError, 'duplicate'):
                MATRIX['report'](SUITE, matrix, receipt)

    def test_reviewed_screen_requires_measured_current_route_before_writing_hints(self):
        hints = []
        route = SimpleNamespace(id='opencode:example-free', kind='opencode', model='example-free')
        worker = SimpleNamespace(
            free=lambda: [route], clock=lambda: 50, policy={'evidence_max_age_seconds': 20},
            identity=lambda r, t: [t, r.id],
            record_screen=lambda *a, **kw: hints.append((a, kw)),
        )
        arm = {'id': 'a', 'provider': route.kind, 'model': route.model, 'effort': 'default'}
        row = {**arm, 'route': route.id, 'task_identity': ['onboard', route.id], 'observed_at': 40,
               'latency_ms': 80, 'status': 'ok', 'output': {'summary': 'Synthetic summary.'}}
        def record(observation):
            return PERSONAL['record_screen'](worker, 'onboard', MATRIX, {'a': arm},
                                             {('ferry', 'a'): observation}, 'ferry')
        for change in ({}, {'rubric_verdict': 'pass', 'observed_at': 1},
                       {'rubric_verdict': 'pass', 'task_identity': ['old', route.id]}):
            with self.assertRaises(ValueError):
                record({**row, **change})
        self.assertEqual(hints, [])
        self.assertEqual(record({**row, 'rubric_verdict': 'pass'})['attempts'], 0)
        self.assertEqual(hints, [((route, 'onboard', 'pass', 80), {'observed_at': 40})])

    def test_probe_debits_before_request_and_does_not_promote_proxy_echo(self):
        calls = []
        @contextmanager
        def call_attempt(route, purpose, unknown, task, source):
            self.assertEqual((task, source), ('onboard', 'manual_eval'))
            calls.append(('debit', purpose))
            yield

        def http(url, *, key, body):
            self.assertTrue(url.endswith('/v1/responses'))
            effort = body['model'].split('(')[1].rstrip(')')
            self.assertNotIn('tools', body)
            self.assertFalse(body['store'])
            calls.append(('request', effort))
            return {'model': 'gpt-6-luna', 'status': 'completed', 'reasoning': {'effort': effort},
                    'usage': {'output_tokens_details': {'reasoning_tokens': 42}}, 'output': []}

        p = {
            'PROXY': 'https://fixture.invalid/v1/chat/completions',
            'task_input': lambda *a: ('instruction', 'input'), 'ONBOARD': 'onboard',
            'Failed': ValueError,
        }
        w = SimpleNamespace(cfg={'cliproxy_key': 'dummy'}, call_attempt=call_attempt, http=http)
        route = SimpleNamespace(model='gpt-6-luna', response_model='gpt-6-luna', bucket='s')
        for effort in ('low', 'high'):
            row = {}
            PERSONAL['probe_effort'](p, w, route, 2, effort, 'fiction', row)
            self.assertEqual(row['reported_effort'], effort)
            self.assertEqual(row['status'], 'unverified_effort')
        self.assertEqual(
            calls, [('debit', 'eval'), ('request', 'low'), ('debit', 'eval'), ('request', 'high')]
        )

    def test_deployed_contract_does_not_invent_quota_or_promote_catalog(self):
        calls = []

        def get(path, key=None):
            calls.append((path, bool(key)))
            if path == '/api/ping':
                return 200, {}
            if path == '/v1/openapi.json':
                return 200, {'info': {'version': 'fixture'}, 'paths': {'/v1/models': {'get': {
                    'parameters': [{'in': 'query', 'name': 'available'}]}}}}
            if path == '/v1/models':
                return 401, None
            self.assertEqual(path, '/v1/models?available=true')
            return 200, {'data': [
                {'id': 'auto'}, {'id': 'example:synthetic', 'execution_status': 'ready'},
            ]}

        self.assertEqual(FREE['observe'](get)['catalog_state'], 'key_missing')
        info = FREE['observe'](get, 'dummy')
        self.assertFalse(info['usage_documented'])
        self.assertFalse(info['route_receipt_documented'])
        self.assertEqual(info['catalog_reported_states'], {'ready': 1})
        self.assertEqual(info['qualified_routes'], 0)
        self.assertNotIn(('/v1/usage', True), calls)


if __name__ == '__main__':
    unittest.main()
