#!/usr/bin/env python
"""Inventory the personal FreeLLMAPI deployment without invoking a model."""
import argparse
import json
import os
from collections import Counter
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

ORIGIN = 'https://freellmapi.ilude.com'
MAX_BYTES = 4_000_000


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def get(path, key=None):
    opener = build_opener(ProxyHandler({}), NoRedirect)
    headers = {'Accept': 'application/json'}
    if key:
        headers['Authorization'] = 'Bearer ' + key
    try:
        with opener.open(Request(ORIGIN + path, headers=headers), timeout=12) as response:
            raw = response.read(MAX_BYTES + 1)
            if len(raw) > MAX_BYTES:
                return response.status, None
            return response.status, json.loads(raw)
    except HTTPError as exc:
        status = exc.code
        exc.close()
        return status, None
    except (OSError, ValueError, RecursionError):
        return None, None


def observe(request, key=None):
    health, _ = request('/api/ping')
    spec_status, doc = request('/v1/openapi.json')
    doc = doc if isinstance(doc, dict) else {}
    paths = doc.get('paths') or {}
    list_op = paths.get('/v1/models', {}).get('get', {})
    filters = sorted(q['name'] for q in list_op.get('parameters', [])
                     if q.get('in') == 'query' and isinstance(q.get('name'), str))
    chat = paths.get('/v1/chat/completions', {}).get('post', {})
    chat_headers = chat.get('responses', {}).get('200', {}).get('headers', {})
    result = {'health_http': health, 'openapi_http': spec_status,
              'openapi_version': (doc.get('info') or {}).get('version'),
              'catalog_filters': filters, 'usage_documented': '/v1/usage' in paths,
              'route_receipt_documented': 'x-routed-via' in {key.lower() for key in chat_headers},
              'qualified_routes': 0}
    if not key:
        result['catalog_http'], _ = request('/v1/models')
        result['catalog_state'] = (
            'key_missing' if result['catalog_http'] == 401 else 'not_authenticated'
        )
        return result
    query = [
        item for var, item in (
            ('available', 'available=true'), ('provider_qualified', 'provider_qualified=true')
        ) if var in filters
    ]
    status, body = request('/v1/models' + ('?' + '&'.join(query) if query else ''), key)
    models = body.get('data') if isinstance(body, dict) else None
    result.update(
        catalog_http=status,
        catalog_state='observed' if isinstance(models, list) else 'unavailable',
    )
    if isinstance(models, list):
        ids = [
            row['id'] for row in models if isinstance(row, dict) and isinstance(row.get('id'), str)
        ]
        counts = Counter(row.get('execution_status') for row in models if isinstance(row, dict)
                         and row.get('execution_status') in ('ready', 'needsKey', 'exhausted'))
        result.update(
            catalog_models=len(ids),
            catalog_reported_states=dict(counts),
            qualified_aliases_observed=sum(
                1 for m in ids if ':' in m and not m.startswith(('auto:', 'fusion:'))
            ),
        )
    if result['usage_documented']:
        result['usage_http'], _ = request('/v1/usage', key)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        '--authenticated', action='store_true', help='read FREELLMAPI_API_KEY from environment'
    )
    args = parser.parse_args()
    key = os.environ.get('FREELLMAPI_API_KEY') if args.authenticated else None
    if args.authenticated and not key:
        parser.error('FREELLMAPI_API_KEY is not set')
    print(json.dumps(observe(get, key), indent=2))


if __name__ == '__main__':
    main()
