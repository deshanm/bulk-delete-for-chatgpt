<p align="center"><img src="assets/icon-512.png" width="96" alt=""></p>

# Bulk Delete for ChatGPT

Delete the ChatGPT chats you choose, many at once. Click the icon and checkboxes appear in ChatGPT's own sidebar. Tick chats, click **Delete**, confirm once.

![Tick chats in the sidebar](store/1-select.png)

## How to use
1. Open [chatgpt.com](https://chatgpt.com/) and click the Bulk Delete icon in the toolbar.
2. Tick chats in the sidebar. Shift-click ticks a range. Scroll the sidebar to load older chats.
3. Click **Delete** at the bottom of the sidebar and confirm.

Click the icon again, or press <kbd>Esc</kbd>, to turn the checkboxes off. You can stop a run at any time; chats that weren't reached stay ticked. Keep the tab in front while it runs; it pauses if you switch away.

## Good to know
- **Deletion is permanent.** ChatGPT can't restore deleted chats. Try one throwaway chat first.
- **It stops when unsure.** Each chat goes through ChatGPT's own menu and confirmation. A chat whose confirmation doesn't name it is skipped (an untitled "New chat" must show a blank name); two failures in a row stop the run.
- **Private.** No servers, no analytics, nothing stored. It reads chat titles in the sidebar of the tab you click it in, and nothing else.
- Chats with custom GPTs are included. Chats inside Projects are left alone.
- ChatGPT must be set to English (its Delete menu item is matched by name).

## Install from source
1. Clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.

## Development
| Path | What it is |
|---|---|
| `cleaner.js` | The sidebar checkboxes, the bar and the guarded delete steps. Injected on click; nothing runs otherwise. |
| `background.js` | Injects `cleaner.js` when you click the icon, or opens ChatGPT if you're elsewhere. |
| `dev/mock-chatgpt.html` | A synthetic ChatGPT-like page. Tests and screenshots never touch the real site. |
| `dev/test_cleaner.py` | Playwright test: `python3 dev/test_cleaner.py` |
| `dev/store_assets.py` | Renders the store screenshots and promo tile into `store/`. |
| `assets/icon.svg` | Icon source (`icon-small.svg` is the 16 px version). |
| `scripts/package.sh` | Builds `dist/bulk-delete-for-chatgpt-<version>.zip` for the Chrome Web Store. |
| `STORE.md`, `PRIVACY.md` | Store listing copy and privacy policy. |

Bulk Delete for ChatGPT is not made by, affiliated with, or endorsed by OpenAI. ChatGPT is a trademark of OpenAI.
