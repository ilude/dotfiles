"""OAuth for the Grok MCP origin. Tailscale Serve authenticates the approving account."""

from __future__ import annotations

import base64
import binascii
import hashlib
import os
import secrets
import sqlite3
import time
from html import escape
from pathlib import Path
from urllib.parse import unquote, urlencode

import uvicorn
from mcp.server.auth.provider import (
    AccessToken,
    AuthorizationCode,
    AuthorizeError,
    RefreshToken,
    RegistrationError,
    TokenError,
    construct_redirect_uri,
)
from mcp.server.auth.settings import AuthSettings, ClientRegistrationOptions, RevocationOptions
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken
from starlette.requests import Request
from starlette.responses import HTMLResponse, PlainTextResponse, RedirectResponse

SCOPE = "agent-comms"
GROK_CALLBACK = "https://www.cursor.com/agents/mcp/oauth/callback"


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


class Provider:
    """The MCP SDK handles discovery, client authentication, redirect checks and PKCE."""

    def __init__(self, origin, state, login):
        self.origin = origin
        self.resource = origin + "/mcp"
        self.login = login
        self.pending = {}
        self.codes = {}
        self.db = sqlite3.connect(state / "oauth.sqlite")
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, metadata TEXT);
            CREATE TABLE IF NOT EXISTS grants (
                client TEXT, access TEXT PRIMARY KEY, refresh TEXT UNIQUE,
                access_exp INTEGER, refresh_exp INTEGER
            );
        """)

    async def register_client(self, client_info):
        if any(str(uri) != GROK_CALLBACK for uri in client_info.redirect_uris):
            raise RegistrationError("invalid_redirect_uri", "Use the Grok Bot callback")
        with self.db:
            self.db.execute(
                "INSERT INTO clients VALUES (?,?)",
                (client_info.client_id, client_info.model_dump_json()),
            )

    async def get_client(self, client_id):
        row = self.db.execute("SELECT metadata FROM clients WHERE id=?", (client_id,)).fetchone()
        return OAuthClientInformationFull.model_validate_json(row[0]) if row else None

    async def authorize(self, client, params):
        if str(params.redirect_uri) != GROK_CALLBACK:
            raise AuthorizeError("invalid_request", "Not the Grok Bot callback")
        if params.resource and params.resource != self.resource:
            raise AuthorizeError("invalid_request", "Unexpected MCP resource")
        if params.scopes and params.scopes != [SCOPE]:
            raise AuthorizeError("invalid_scope")
        now = time.time()
        self.pending = {k: v for k, v in self.pending.items() if v[0] > now}
        self.codes = {k: v for k, v in self.codes.items() if v.expires_at > now}
        key = secrets.token_urlsafe(32)
        self.pending[key] = (now + 300, client, params)
        return self.origin + "/consent/" + key

    async def consent(self, request):
        if request.headers.getlist("tailscale-user-login") != [self.login]:
            return PlainTextResponse("Connect to your personal Tailscale account to approve.", 403)
        key = request.path_params["key"]
        pending = self.pending.get(key)
        if not pending or pending[0] <= time.time():
            return PlainTextResponse("Expired. Start a new sign-in.", 400)
        _, client, params = pending
        headers = {
            "Cache-Control": "no-store",
            "Referrer-Policy": "same-origin",
            "Content-Security-Policy": (
                "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
            ),
        }
        if request.method == "GET":
            return HTMLResponse(
                f"""<!doctype html><meta charset=utf-8>
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <title>Agent Communications</title>
            <style>body{{color-scheme:dark;background:#121417;color:#eee;font:18px/1.5 system-ui;
            max-width:35em;margin:8vh auto;padding:1em;overflow-wrap:anywhere}}
            button{{padding:.7em 1em;font:inherit}}</style>
            <h1>Connect Grok Bot?</h1>
            <p>Agent Communications via {escape(client.client_name or "Cursor")}</p>
            <p>Access goes to: <strong>{escape(str(params.redirect_uri))}</strong></p>
            <p>This client can send tasks to T3 Home and Hermes with their existing permissions
            and read remote results. Approve only a sign-in you started.</p>
            <form method=post><button name=decision value=deny>Deny</button>
            <button name=decision value=approve>Approve access</button></form>""",
                headers=headers,
            )
        if request.headers.get("origin") != self.origin:
            return PlainTextResponse("Invalid origin", 403)
        form = await request.form()
        if self.pending.pop(key, None) is None or pending[0] <= time.time():
            return PlainTextResponse("Expired sign-in", 400)
        if form.get("decision") == "approve":
            code = secrets.token_urlsafe(32)
            self.codes[code] = AuthorizationCode(
                code=code,
                client_id=client.client_id,
                scopes=[SCOPE],
                expires_at=time.time() + 60,
                resource=self.resource,
                code_challenge=params.code_challenge,
                redirect_uri=params.redirect_uri,
                redirect_uri_provided_explicitly=params.redirect_uri_provided_explicitly,
            )
            result = {"code": code}
        else:
            result = {"error": "access_denied"}
        target = construct_redirect_uri(str(params.redirect_uri), state=params.state, **result)
        return RedirectResponse(target, status_code=303, headers=headers)

    async def load_authorization_code(self, client, authorization_code):
        return self.codes.get(authorization_code)

    async def exchange_authorization_code(self, client, authorization_code):
        if not self.codes.pop(authorization_code.code, None):
            raise TokenError("invalid_grant")
        return self.issue(client.client_id)

    def issue(self, client_id, previous=None):
        now = int(time.time())
        access, refresh = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        with self.db:
            self.db.execute("DELETE FROM grants WHERE refresh_exp<=?", (now,))
            if previous:
                removed = self.db.execute(
                    "DELETE FROM grants WHERE refresh=? AND client=?", (digest(previous), client_id)
                )
                if not removed.rowcount:
                    raise TokenError("invalid_grant")
            self.db.execute(
                "INSERT INTO grants VALUES (?,?,?,?,?)",
                (client_id, digest(access), digest(refresh), now + 3600, now + 30 * 86400),
            )
        return OAuthToken(access_token=access, refresh_token=refresh, expires_in=3600, scope=SCOPE)

    async def load_access_token(self, token):
        row = self.db.execute(
            "SELECT client,access_exp FROM grants WHERE access=? AND access_exp>?",
            (digest(token), time.time()),
        ).fetchone()
        if row:
            return AccessToken(
                token=token,
                client_id=row[0],
                expires_at=row[1],
                scopes=[SCOPE],
                resource=self.resource,
            )

    async def load_refresh_token(self, client, refresh_token):
        row = self.db.execute(
            "SELECT client,refresh_exp FROM grants WHERE refresh=? AND client=?",
            (digest(refresh_token), client.client_id),
        ).fetchone()
        if row:
            return RefreshToken(
                token=refresh_token,
                client_id=row[0],
                expires_at=row[1],
                scopes=[SCOPE],
                resource=self.resource,
            )

    async def exchange_refresh_token(self, client, refresh_token, scopes):
        return self.issue(client.client_id, refresh_token.token)

    async def revoke_token(self, token):
        value = digest(token.token)
        with self.db:
            self.db.execute("DELETE FROM grants WHERE access=? OR refresh=?", (value, value))


def remote_app(status):
    state = Path(os.environ["STATE_DIRECTORY"])
    owner = status["Self"]
    login = status["User"][str(owner["UserID"])]["LoginName"]
    if not login or owner.get("Tags"):
        raise RuntimeError("Expected a user-owned Tailscale server")
    host = status["Self"]["DNSName"].rstrip(".") + ":8443"
    origin = "https://" + host
    provider = Provider(origin, state, login)
    app = FastMCP(
        "agent-comms",
        stateless_http=True,
        json_response=True,
        auth_server_provider=provider,
        auth=AuthSettings(
            issuer_url=origin,
            resource_server_url=provider.resource,
            required_scopes=[SCOPE],
            validate_token_resource=True,
            client_registration_options=ClientRegistrationOptions(
                enabled=True, default_scopes=[SCOPE], valid_scopes=[SCOPE]
            ),
            revocation_options=RevocationOptions(enabled=True),
        ),
        transport_security=TransportSecuritySettings(
            allowed_hosts=[host], allowed_origins=[origin]
        ),
    )
    app.custom_route("/consent/{key}", methods=["GET", "POST"])(provider.consent)
    return app


async def serve_remote(app):
    http = app.streamable_http_app()

    async def endpoint(scope, receive, send):
        # MCP SDK 1.30 requires client_id in the form even for HTTP Basic.
        # Keep the Authorization header intact: SDK verifies both ID and secret.
        if scope["type"] == "http" and scope["path"] in {"/token", "/revoke"}:
            request = Request(scope, receive)
            auth = request.headers.get("authorization", "")
            if auth.startswith("Basic "):
                try:
                    raw = base64.b64decode(auth[6:], validate=True).decode()
                except (ValueError, binascii.Error):
                    return await PlainTextResponse("Invalid credentials", 401)(scope, receive, send)
                form = dict(await request.form())
                form.setdefault("client_id", unquote(raw.partition(":")[0]))
                if scope["path"] == "/revoke":
                    form.setdefault("client_secret", "")
                body = urlencode(form).encode()

                async def form_body():
                    return {"type": "http.request", "body": body, "more_body": False}

                return await http(scope, form_body, send)
        return await http(scope, receive, send)

    config = uvicorn.Config(
        endpoint,
        host="127.0.0.1",
        port=3874,
        access_log=False,
        proxy_headers=False,
    )
    await uvicorn.Server(config).serve()
