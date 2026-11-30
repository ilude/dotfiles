---
name: receipt-printer
description: Print text, checklists, and images on the Sunydog TECH CLA58 USB thermal receipt printer from Windows, or diagnose why it is not printing. Use for requests to print a receipt, shopping list, prep schedule, or webpage content on this printer.
---

# Receipt printer

Use [Print-Receipt.ps1](scripts/Print-Receipt.ps1) from Windows PowerShell 7 (`pwsh`, not WSL). Resolve the script path from this skill directory. It detects the CLA58 by USB VID/PID `6868:0200` and sends 384-dot ESC/POS graphics through Windows' built-in USB printing interface. No Windows print queue, vendor driver install, or elevation is needed.

- **Text or checklist:** Pass a UTF-8 file with `-TextPath`. The helper wraps text to fit. A line starting with `# ` is a centered title, `## ` starts a section, and `- [ ] ` or `- [x] ` draws a checkbox. Other lines print as text. Use system temp for a generated input file and remove it afterward.
- **Image:** Pass a local PNG or JPEG with `-ImagePath`. The helper scales down to fit the print width and converts to black and white. Use high-contrast art.
- **Webpage:** Load [web-tools](../web-tools/SKILL.md). Fetch the page, use rendered retrieval if the content is populated by JavaScript, and turn the requested content into a text/checklist file. Leave out navigation and site controls when printing a list.

```powershell
& $printerScript -TextPath $receiptFile
& $printerScript -ImagePath $imageFile
```

When troubleshooting, run `pnputil /enum-interfaces /enabled /class '{28d78fad-5a12-11d1-ae5b-0000f803a8c2}'`. Look for `USB#VID_6868&PID_0200#`. Windows may show the child as “No Printer Attached” even when the parent interface is enabled. If the interface is absent, check printer power and the USB data cable. If the write succeeded but nothing is visible, check the paper and its orientation. Report a successful send as **sent**; only the person at the printer can confirm what came out.
