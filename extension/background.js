// Right-click menu: "Summarize with PrecisAI" for pages, links and selected text.
import { APP_URL } from "./config.js";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "page", title: "Summarize this page with PrecisAI", contexts: ["page"] });
  chrome.contextMenus.create({ id: "link", title: "Summarize this link with PrecisAI", contexts: ["link"] });
  chrome.contextMenus.create({ id: "selection", title: "Summarize selected text with PrecisAI", contexts: ["selection"] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const params = new URLSearchParams();
  if (info.menuItemId === "selection") {
    params.set("text", info.selectionText || "");
    params.set("title", tab?.title || "");
  } else {
    params.set("url", info.menuItemId === "link" ? info.linkUrl : info.pageUrl || tab?.url);
  }
  chrome.tabs.create({ url: `${APP_URL}/?${params}` });
});
