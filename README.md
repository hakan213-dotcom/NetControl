# Smart WiFi Management System

## Run
1. Install Node.js LTS.
2. Open this folder in VS Code.
3. Open Terminal in VS Code and run:
   `npm install`
4. Run:
   `npm start`
5. Open `http://localhost:3000`

## Windows notes
- For the experimental firewall action, run VS Code as Administrator.
- Add the client IPv4 address manually to a registered device before testing Block.
- `Scan network` reads Windows' IPv4 neighbor table; it may not show every connected hotspot client.
- The firewall rule is a best-effort Windows host firewall rule. Windows Mobile Hotspot/Internet Connection Sharing may forward client traffic in a way that this host rule does not filter. Verify on an isolated network before presenting it as real client blocking.
- Traffic Engineering values and Content Moderation domains are stored as policies in this prototype. They are NOT enforced on hotspot clients. True per-client shaping and DNS filtering need a network enforcement point (for example, a router with QoS/firewall/DNS filtering or a dedicated gateway).
- Do not use this on a network you do not own or have permission to administer.

This project is a working dashboard prototype with a small experimental Windows firewall integration, not a complete router replacement.
