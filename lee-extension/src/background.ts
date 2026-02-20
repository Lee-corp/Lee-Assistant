import { LAST_ROUTE_KEY } from "~Shared/Config/storage.config"

export {}

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })

const SF_OPPORTUNITY_REGEX = /\/Opportunity\/([a-zA-Z0-9]{15,18})/
const LAST_RESOLVED_KEY = "last-resolved-sf-id"
const panelOpenTabs = new Set<number>()

async function handleTabUrl(url: string, tabId: number) {
  const match = url.match(SF_OPPORTUNITY_REGEX)

  if (!match || !match[1]) {
    chrome.action.setBadgeText({ text: "", tabId }).catch(() => {})
    return
  }

  const sfId = match[1]

  try {
    const data = await chrome.storage.local.get(LAST_RESOLVED_KEY)
    if (data?.[LAST_RESOLVED_KEY] === sfId) {
      chrome.action.setBadgeText({ text: "SF", tabId }).catch(() => {})
      chrome.action
        .setBadgeBackgroundColor({ color: "#4F46E5", tabId })
        .catch(() => {})
      return
    }
  } catch {}

  chrome.action.setBadgeText({ text: "SF", tabId }).catch(() => {})
  chrome.action
    .setBadgeBackgroundColor({ color: "#4F46E5", tabId })
    .catch(() => {})

  await chrome.storage.sync.set({
    [LAST_ROUTE_KEY]: JSON.stringify("/resolve-opportunity"),
    state: JSON.stringify({ sfId })
  })
  await chrome.storage.local.set({ [LAST_RESOLVED_KEY]: sfId })
}

// --- Ribbon injection (runs in page context via executeScript) ---

function injectRibbon(): string {
  if (!/\/Opportunity\/([a-zA-Z0-9]{15,18})/.test(window.location.href)) {
    document.getElementById("lee-ribbon")?.remove()
    return "not_opp"
  }
  if (document.getElementById("lee-ribbon")) return "exists"

  const iconUrl = chrome.runtime.getURL("assets/icon.png")

  const ribbon = document.createElement("div")
  ribbon.id = "lee-ribbon"
  ribbon.innerHTML = `
    <style>
      @keyframes lee-slide-in {
        0% { transform: translateX(100%); }
        60% { transform: translateX(-8px); }
        80% { transform: translateX(3px); }
        100% { transform: translateX(0); }
      }
      @keyframes lee-pulse {
        0%, 100% { box-shadow: 0 4px 15px rgba(79, 70, 229, 0.4); }
        50% { box-shadow: 0 4px 25px rgba(79, 70, 229, 0.7); }
      }
      #lee-ribbon {
        position: fixed;
        right: 0;
        bottom: 5%;
        z-index: 2147483647;
        animation: lee-slide-in 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
      }
      #lee-ribbon .lee-tab {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px 10px 12px;
        background: linear-gradient(135deg, #4F46E5, #6D5BF7);
        color: white;
        border: none;
        border-radius: 12px 0 0 12px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 4px 15px rgba(79, 70, 229, 0.4);
        transition: all 0.25s ease;
        animation: lee-pulse 2s ease-in-out 1s 3;
      }
      #lee-ribbon .lee-tab:hover {
        padding-right: 22px;
        background: linear-gradient(135deg, #4338CA, #5B4FE5);
        box-shadow: 0 6px 20px rgba(79, 70, 229, 0.6);
      }
      #lee-ribbon .lee-tab:active {
        transform: scale(0.97);
      }
      #lee-ribbon .lee-tab img {
        width: 22px;
        height: 22px;
        border-radius: 5px;
        flex-shrink: 0;
      }
    </style>
    <button class="lee-tab">
      <img src="${iconUrl}" alt="Lee" />
      <span>Chat With Lee</span>
    </button>
  `

  ribbon.querySelector("button")!.addEventListener("click", (e) => {
    e.stopPropagation()
    e.preventDefault()

    ribbon.style.transition = "transform 0.3s ease-in"
    ribbon.style.transform = "translateX(100%)"
    setTimeout(() => ribbon.remove(), 300)
    chrome.runtime.sendMessage({ type: "OPEN_SIDE_PANEL" })
  })

  document.body.appendChild(ribbon)
  return "done"
}

function removeRibbon(): string {
  document.getElementById("lee-ribbon")?.remove()
  return "cleaned"
}

// --- Injection with short-lived retries (for initial injection) ---

function tryInject(tabId: number, attempt: number) {
  if (panelOpenTabs.has(tabId)) return

  chrome.scripting
    .executeScript({ target: { tabId }, func: injectRibbon })
    .then((results) => {
      const r = results?.[0]?.result as string
      if (r === "done" || r === "exists") {
        // Success! The alarm handles ongoing maintenance.
      } else if (r !== "not_opp" && attempt < 15) {
        setTimeout(() => tryInject(tabId, attempt + 1), 1000)
      }
    })
    .catch(() => {
      if (attempt < 15) {
        setTimeout(() => tryInject(tabId, attempt + 1), 1000)
      }
    })
}

// --- Persistent alarm: re-checks the active tab every 30s ---
// This survives service worker termination. If SF destroyed
// the ribbon, it re-injects it.

const ALARM_NAME = "lee-ribbon-check"

chrome.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 })

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !tab.url) return
    if (!tab.url.match(SF_OPPORTUNITY_REGEX)) return
    if (panelOpenTabs.has(tab.id)) return

    chrome.scripting
      .executeScript({ target: { tabId: tab.id }, func: injectRibbon })
      .catch(() => {})
  } catch {}
})

// --- Event listeners ---

chrome.runtime.onMessage.addListener(async (message, sender) => {
  if (message.type === "OPEN_SIDE_PANEL" && sender.tab?.id) {
    const tabId = sender.tab.id
    const url = sender.tab.url || ""
    panelOpenTabs.add(tabId)
    chrome.sidePanel.open({ tabId }).catch(() => {})
    chrome.scripting
      .executeScript({ target: { tabId }, func: removeRibbon })
      .catch(() => {})

    const match = url.match(SF_OPPORTUNITY_REGEX)
    if (match?.[1]) {
      const sfId = match[1]
      await chrome.storage.sync.set({
        [LAST_ROUTE_KEY]: JSON.stringify("/resolve-opportunity"),
        state: JSON.stringify({ sfId })
      })
      await chrome.storage.local.set({ [LAST_RESOLVED_KEY]: sfId })
      chrome.action.setBadgeText({ text: "SF", tabId }).catch(() => {})
      chrome.action
        .setBadgeBackgroundColor({ color: "#4F46E5", tabId })
        .catch(() => {})
    } else {
      handleTabUrl(url, tabId)
    }
  }

  if (message.type === "SIDEBAR_OPENED") {
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      })
      if (tab?.id) {
        panelOpenTabs.add(tab.id)
        chrome.scripting
          .executeScript({ target: { tabId: tab.id }, func: removeRibbon })
          .catch(() => {})
      }
    } catch {}
  }
})

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!tab.url) return

  if (changeInfo.url || changeInfo.status === "complete") {
    panelOpenTabs.delete(tabId)
    handleTabUrl(tab.url, tabId)

    if (tab.url.match(SF_OPPORTUNITY_REGEX)) {
      const delay = changeInfo.status === "complete" ? 3000 : 4000
      setTimeout(() => tryInject(tabId, 0), delay)
    } else if (changeInfo.url) {
      chrome.scripting
        .executeScript({ target: { tabId }, func: removeRibbon })
        .catch(() => {})
    }
  }
})

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId)
    if (tab?.url) handleTabUrl(tab.url, activeInfo.tabId)
  } catch {}
})
