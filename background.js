chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  let onChatGPT = false;
  try { onChatGPT = new URL(tab.url).origin === 'https://chatgpt.com'; } catch {}
  if (!onChatGPT) {
    // Not on ChatGPT: take the user there. One more click adds the checkboxes.
    await chrome.tabs.create({ url: 'https://chatgpt.com/', index: tab.index + 1 });
    return;
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['cleaner.js'] });
    await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    await chrome.action.setTitle({ tabId: tab.id, title: "Bulk Delete couldn't open here. Reload ChatGPT and try again." });
  }
});
