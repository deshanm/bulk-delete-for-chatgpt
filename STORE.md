# Chrome Web Store listing: Bulk Delete for ChatGPT

Everything to paste into the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole), in the order the dashboard asks for it.

Upload: `dist/bulk-delete-for-chatgpt-<version>.zip` (build it with `./scripts/package.sh`).

---

## Store listing tab

### Name (from the manifest)
Bulk Delete for ChatGPT

### Summary (from the manifest, 132 characters max)
Adds checkboxes to your ChatGPT sidebar. Tick the chats you don't want and delete them in one go. Runs only in your browser.

### Description
```
Delete many ChatGPT chats at once, right from the sidebar.

HOW IT WORKS
1. Open chatgpt.com and click the Bulk Delete icon in your toolbar. Checkboxes appear on your chats.
2. Tick the ones you want gone. Shift-click ticks a range. Scroll the sidebar to load older chats.
3. Click Delete and confirm once.

You can stop at any time. Chats that weren't reached stay ticked. Keep the ChatGPT tab in front while it runs; it pauses if you switch away.

SAFE BY DESIGN
• Nothing is ticked until you tick it.
• Each chat goes through ChatGPT's own Delete menu and confirmation. If the confirmation doesn't match the chat you picked, that chat is skipped and left alone.
• If two chats in a row can't be confirmed, the run stops instead of guessing.

PRIVATE
• No servers, no analytics, no tracking, nothing stored.
• Runs only when you click the icon, and only in that tab.
• Reads chat titles in the sidebar, never your conversations.

GOOD TO KNOW
• Deleted chats can't be recovered. Try it on one chat first.
• Chats with custom GPTs are included. Chats inside Projects are left alone.
• ChatGPT must be set to English, since its Delete menu item is matched by name.

Bulk Delete for ChatGPT is an independent tool. It is not made by, affiliated with, or endorsed by OpenAI. ChatGPT is a trademark of OpenAI.
```

### Category
Productivity → Workflow & Planning

### Language
English

### Graphic assets
| Asset | File | Size |
|---|---|---|
| Store icon | `icons/128.png` | 128×128 (96×96 artwork, 16 px transparent padding) |
| Screenshot 1 | `store/1-select.png` | 1280×800 |
| Screenshot 2 | `store/2-confirm.png` | 1280×800 |
| Screenshot 3 | `store/3-progress.png` | 1280×800 |
| Screenshot 4 | `store/4-dark.png` | 1280×800 |
| Small promo tile | `store/promo-small-440x280.png` | 440×280 |

Screenshots are rendered from the real extension on a synthetic page with made-up chat titles: `python3 dev/store_assets.py`.

### Additional fields
- **Official URL:** none
- **Homepage URL:** `https://github.com/deshanm/bulk-delete-for-chatgpt`
- **Support URL:** `https://github.com/deshanm/bulk-delete-for-chatgpt/issues`

---

## Privacy practices tab

### Single purpose
```
Lets the user select chats in their ChatGPT sidebar and delete them in bulk, using ChatGPT's own Delete control.
```

### Permission justifications
**activeTab**
```
Gives access only to the ChatGPT tab where the user clicks the toolbar icon, so the extension can add checkboxes to the chats in that tab's sidebar. It has no access to other tabs or sites.
```
**scripting**
```
Injects the extension's own script (cleaner.js, included in the package), which adds the checkboxes and Delete bar, into that tab when the icon is clicked. Nothing runs before the click.
```
**Host permissions:** none requested.

### Remote code
No, I am not using remote code. All JavaScript is in the package.

### Data usage
Tick **none** of the data types. The extension reads chat titles in the open tab, never sends them anywhere, and stores nothing.

Certify all three:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

### Privacy policy URL
`https://github.com/deshanm/bulk-delete-for-chatgpt/blob/main/PRIVACY.md`

---

## Distribution tab
- **Visibility:** Public (or Unlisted for a soft launch with friends first)
- **Regions:** All regions
- **Pricing:** Free

---

## Before you submit
- [ ] Test on your own ChatGPT account with 2–3 throwaway chats: Delete, Stop, closing with Esc.
- [ ] Bump `version` in `manifest.json` for every upload.
