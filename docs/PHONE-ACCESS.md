# Reaching JARVIS from the phone

Until Milestone 5, the JARVIS server runs on the PC. The phone (Samsung Galaxy A55, Chrome)
can only reach it when **both are on the same network**. From Milestone 5 the server is hosted
with HTTPS, and the phone works on mobile data from anywhere.

## Which networks work

| Setup | Works? |
| --- | --- |
| PC and phone on the same home Wi-Fi | Yes |
| PC connected to the phone's hotspot | Yes (current setup) |
| Phone on mobile data, PC at home | No, not until Milestone 5 |
| PC and phone on different Wi-Fi networks | No |

Milestone 0 does not need the phone. Phone testing starts in Milestone 1.

## Find the PC's address

```powershell
(Get-NetIPConfiguration | Where-Object IPv4DefaultGateway).IPv4Address.IPAddress
```

This prints something like `10.177.143.1`. The phone uses that address.

**The address can change** when the hotspot or router restarts. If the phone stops connecting,
run the command again and update `CORS_ORIGINS` in `server\.env`, for example:

```
CORS_ORIGINS=http://localhost:5173,http://10.177.143.1:5173
```

## Let the phone through Windows Firewall

Windows blocks incoming connections on networks it marks **Public**. Check the category:

```powershell
Get-NetConnectionProfile | Select-Object Name, NetworkCategory
```

If it says `Public`, switch it to `Private` (Administrator PowerShell):

```powershell
Set-NetConnectionProfile -Name "<the Name shown above>" -NetworkCategory Private
```

If Windows asks whether Node.js may use the network, allow **Private networks** only.

## Quick test from the phone

1. On the PC: `npm run dev:server`
2. On the Galaxy, in Chrome: `http://<PC address>:3000/health`
3. Text containing `"connected":true` means the phone reaches JARVIS and the database.
4. Stop the server on the PC with Ctrl+C.

For the web app: run `npm run dev:web` as well, then open `http://<PC address>:5173` on the phone.
