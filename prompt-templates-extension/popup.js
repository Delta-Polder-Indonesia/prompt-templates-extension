const button = document.getElementById("btnInject");
const statusEl = document.getElementById("status");
const siteInfo = document.getElementById("siteInfo");
let currentTab = null;
let busy = false;
function setStatus(message, isError = false) { statusEl.textContent = message; statusEl.dataset.error = String(isError); }
async function prepareCurrentTab() {
  button.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id && tab.url) {
      const url = new URL(tab.url); currentTab = { id: tab.id, url: tab.url }; siteInfo.textContent = url.hostname;
      if (!["http:", "https:"].includes(url.protocol)) { setStatus("Panel hanya tersedia pada halaman HTTP atau HTTPS.", true); return; }
      button.disabled = false; setStatus("Siap membuka workspace pada situs ini."); return;
    }
    siteInfo.textContent = "Halaman aktif tidak tersedia";
  } catch { siteInfo.textContent = "Tidak dapat membaca halaman aktif"; }
  setStatus("Buka halaman web biasa, lalu coba lagi.", true);
}
button.addEventListener("click", async () => {
  if (busy || !currentTab) return;
  let activeUrl;
  try { activeUrl = new URL(currentTab.url); } catch { setStatus("URL halaman aktif tidak valid.", true); return; }
  if (!["http:", "https:"].includes(activeUrl.protocol) || !activeUrl.hostname) { setStatus("Panel hanya dapat dipasang pada halaman HTTP atau HTTPS.", true); return; }
  const originPattern = `${activeUrl.protocol}//${activeUrl.hostname}/*`;
  busy = true; button.disabled = true; button.textContent = "Membuka panel…";
  try {
    const permissionGranted = await chrome.permissions.request({ origins: [originPattern] });
    if (!permissionGranted) throw new Error("Izin situs tidak diberikan.");
    const hostToken = btoa(activeUrl.hostname.toLowerCase()).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/g, "");
    const scheme = activeUrl.protocol === "https:" ? "https" : "http";
    const registrationId = `pt-${scheme}-${hostToken}`;
    const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [registrationId] });
    const script = { id: registrationId, matches: [originPattern], js: ["content.js"], runAt: "document_idle", world: "ISOLATED", persistAcrossSessions: true };
    if (registered.length) await chrome.scripting.updateContentScripts([script]); else await chrome.scripting.registerContentScripts([script]);
    await chrome.scripting.executeScript({ target: { tabId: currentTab.id }, files: ["content.js"], world: "ISOLATED" });
    window.close();
  } catch (error) { setStatus(error?.message || "Tidak dapat memasang panel pada situs ini.", true); }
  finally { busy = false; button.disabled = !currentTab; button.textContent = "Buka panel di situs ini"; }
});
prepareCurrentTab();