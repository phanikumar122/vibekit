chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.action.setBadgeText({ tabId: tab.id, text: '' });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['inspect.js'] });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: 'N/A' });
    await chrome.action.setTitle({
      tabId: tab.id,
      title: 'Open a regular web page to inspect an element.',
    });
  }
});
