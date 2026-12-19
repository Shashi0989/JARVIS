# Reaching JARVIS from the phone

Until Milestone 5, the JARVIS server runs on the PC. The phone (Samsung Galaxy A55, Chrome)
can only reach it when **both are on the same network**. From Milestone 5 the server is hosted
with HTTPS, and the phone works on mobile data from anywhere.

## Which networks work

| Setup | Works? |
| --- | --- |
| PC and phone on the same home Wi-Fi | Yes (current setup, since 2026-12-19) |
| PC connected to the phone's hotspot | Yes (used until 2026-12-18) |
| Phone on mobile data, PC at home | No, not until Milestone 5 |
| PC and phone on different Wi-Fi networks | No |

Milestone 0 does not need the phone. Phone testing starts in Milestone 1.

## Find the PC's address

```powershell
(Get-NetIPConfiguration | Where-Object IPv4DefaultGateway).IPv4Address.IPAddress
```

This prints something like `192.168.1.23` (on the hotspot it was `10.177.143.1`). The phone uses
that address. The server also prints it at start-up: "reachable on the LAN at http://...".

**The address can change** when the hotspot or router restarts. If the phone stops connecting,
run the command again and open the new address on the phone. Nothing in `server\.env` needs to
change: the phone only talks to the web app on port 5173, which forwards `/api` calls to the
server on the same PC (Milestone 1).

## Let the phone through Windows Firewall

Windows blocks incoming connections on networks it marks **Public**, and it asks again for every
new network, so check this after switching Wi-Fi:

```powershell
Get-NetConnectionProfile | Select-Object Name, NetworkCategory
```

If it says `Public`, switch it to `Private` (Administrator PowerShell):

```powershell
Set-NetConnectionProfile -Name "<the Name shown above>" -NetworkCategory Private
```

If Windows asks whether Node.js may use the network, allow **Private networks** only.

## Use JARVIS from the phone

1. On the PC, in two PowerShell windows (both in the repo folder):
   - `npm run dev:server`
   - `npm run dev:web`
2. On the Galaxy, in Chrome: `http://<PC address>:5173`
3. The dot next to "JARVIS" is green when the server and database are reachable.
4. Stop both on the PC with Ctrl+C.

Quick check of the server alone: `http://<PC address>:5173/health` should show `"connected":true`.
