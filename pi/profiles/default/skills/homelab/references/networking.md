# Home networking

The EdgeRouter supplies DHCP and the default gateway. LAN clients should receive only the Technitium virtual IP for DNS. Keepalived moves that address between two Proxmox guests. Advertising the gateway as another resolver lets clients bypass filtering.

## EdgeRouter SSH

Use the [workstation BWS locator](../../../../../../config/bws/README.md) from the dotfiles root. The router login is in `HOMELAB_ENV` and the OpenSSH private key is a separate BWS record. The inventory scalar helper cannot retrieve it. Keep the key in memory and verify the existing host key.

Run this read-only check with `uv run --no-project --with paramiko python -` on stdin. It tests the dedicated key without password or agent fallback.

```python
import io, json, os, re, subprocess
from pathlib import Path

import paramiko

locator = json.loads(Path("config/bws/settings.local.json").read_text())["bws"]
records = json.loads(subprocess.check_output(
    ["bws", "secret", "list", locator["project_id"], "--output", "json"],
    env=dict(os.environ, BWS_ACCESS_TOKEN=os.environ["BITWARDEN_ACCESS_KEY"],
             BWS_SERVER_URL=locator["api_server"].rstrip("/").removesuffix("/api")),
))
values = {r["key"]: r["value"] for r in records
          if r["key"] in {"HOMELAB_ENV", "EDGEROUTER_SSH_PRIVATE_KEY"}}
router = dict(re.findall(r'(?m)^export EDGEROUTER_(ADDR|USER)="?([^"\s]+)', values["HOMELAB_ENV"]))
key = paramiko.Ed25519Key.from_private_key(io.StringIO(values["EDGEROUTER_SSH_PRIVATE_KEY"]))
with paramiko.SSHClient() as ssh:
    ssh.load_system_host_keys()
    ssh.connect(router["ADDR"], username=router["USER"], pkey=key,
                allow_agent=False, look_for_keys=False, timeout=6)
    _, out, err = ssh.exec_command(
        "/opt/vyatta/bin/vyatta-op-cmd-wrapper show configuration commands "
        "| grep -E 'dhcp-server.*(dns-server|default-router)'")
    print(out.read().decode(), err.read().decode())
    raise SystemExit(out.channel.recv_exit_status())
```

## Change LAN DNS

For an authorized change, use the exact shared network and subnet from the readback. In one EdgeOS session run `configure`, edit only the relevant `dns-server` lines, then `compare`, `commit`, `save` and `exit`. For noninteractive SSH run the commands together under `/bin/vbash` after sourcing `/opt/vyatta/etc/functions/script-template`. Stop on failure. To remove a fallback, first confirm the virtual IP is already present and leave `default-router` intact.

```text
delete service dhcp-server shared-network-name <network> subnet <cidr> dns-server <fallback>
```

Read back the router configuration. On Windows renew only the active LAN adapter with `ipconfig /renew "<adapter>"`. Check `netsh interface ipv4 show dnsservers name="<adapter>"` for DHCP origin and the virtual IP alone. Other clients retain their old options until renewal.

## Technitium filtering

- Read `TECHNITIUM_API_URL` and `TECHNITIUM_API_TOKEN` from `HOMELAB_ENV`. Use bearer authentication. Paths below are relative to the configured API base. Discover both nodes through `settings/get`. Check each node's blocking state, list URLs and `dashboard/stats/get` counts. Log and statistics retention can differ by node.
- Preserve the threat feed. HaGeZi's [newly registered domain lists](https://github.com/hagezi/nrd) cover yesterday through day 7 (`domains/nrd7.txt`) and days 8-14 (`domains/nrd14-8.txt`). Coverage depends on feed membership and refresh time. These lists exhausted the original guest memory limits during loading. Check memory and swap on both hosts during refresh.
- On the primary, inspect `allowed/list` and use `allowed/add` with the approved domain. A parent exception also covers subdomains. For feed changes, send the complete comma-separated `blockListUrls` to `settings/set`. Wait for both nodes to load the feeds. If they disagree, check cluster connectivity and configuration sync before editing a peer.
- Query each node, the virtual IP and the client's normal resolver. Test a current sample from each feed, the exception and a known private record. With TXT blocking reports enabled, `Resolve-DnsName <sample> -Type TXT -Server <resolver>` identifies the matching list. Verify address answers separately. If DNS succeeds but HTTPS times out, isolate the connection with `curl --resolve <host>:443:<ip> https://<host>/`.
- For conditional forwarding, test a private override and an unmatched name directly against the upstream. A working override can hide timeouts on misses. Check for a forwarding loop and identify dependent private records before narrowing a zone.
