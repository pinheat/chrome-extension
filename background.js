// Install: open the welcome page (how to use it, and the install shows up in PinHeat's analytics).
// Uninstall: a one-question page, so we learn what was missing.
const SITE = "https://pinheat.com/chrome-extension";
const tag = (c) => `utm_source=chrome-extension&utm_medium=extension&utm_campaign=${c}`;
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.tabs.create({ url: `${SITE}?installed=1&${tag("install")}` });
});
chrome.runtime.setUninstallURL(`${SITE}?removed=1&${tag("uninstall")}`);
