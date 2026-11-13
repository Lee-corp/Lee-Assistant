import { LAST_ROUTE_KEY, storage } from "~Shared/Config/storage.config"
import { BASE_URL } from "~Shared/Api/client.api"
import { TOKEN_KEY } from "~Shared/Constants"


export {}

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })

const SF_OPPORTUNITY_REGEX = /\/Opportunity\/([a-zA-Z0-9]{15,18})/
const LAST_RESOLVED_KEY = "last-resolved-sf-id"
const panelOpenTabs = new Set<number>()

// --- Reminder alarm constants ---
const REMINDER_ALARM_PREFIX = "lee-reminder:"
const REMINDER_SYNC_ALARM = "lee-reminder-sync"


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

// Sync reminder alarms every 30 minutes
chrome.alarms.create(REMINDER_SYNC_ALARM, { periodInMinutes: 30 })

// --- Reminder scheduling ---

async function clearReminderAlarms() {
  try {
    const alarms = await chrome.alarms.getAll()
    await Promise.all(
      alarms
        .filter((alarm) => alarm.name.startsWith(REMINDER_ALARM_PREFIX))
        .map((alarm) => chrome.alarms.clear(alarm.name))
    )
  } catch {}
}

async function scheduleReminderAlarms() {
  try {
    const accessToken = await storage.get(TOKEN_KEY)
    if (!accessToken) {
      await clearReminderAlarms()
      return
    }

    const response = await fetch(`${BASE_URL}/v2/reminders`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!response.ok) return

    const reminders: Array<{
      id: string
      title: string
      description: string
      reminder_date: string
      is_dismissed: boolean
    }> = await response.json()

    await clearReminderAlarms()

    const now = new Date()

    for (const reminder of reminders.filter((item) => !item.is_dismissed)) {
      const alarmName = `${REMINDER_ALARM_PREFIX}${reminder.id}`
      const reminderDate = new Date(reminder.reminder_date)
      
      // If the string is just a date (like 'YYYY-MM-DD'), default to 9:00 AM local time
      if (reminder.reminder_date.length <= 10) {
        reminderDate.setHours(9, 0, 0, 0)
      }

      // Only schedule future alarms
      const timeUntil = reminderDate.getTime() - now.getTime()
      
      if (timeUntil > 0) {
        chrome.storage.local.remove(`reminder-shown:${reminder.id}`)
        
        // Use robust alarms for far future
        chrome.alarms.create(alarmName, {
          when: reminderDate.getTime(),
        })
      } else {
        // Overdue — fire a notification immediately if not already shown
        const shown = await chrome.storage.local.get(`reminder-shown:${reminder.id}`)
        if (!shown[`reminder-shown:${reminder.id}`]) {
          chrome.notifications.create(`reminder-${reminder.id}`, {
            type: "basic",
            iconUrl: chrome.runtime.getURL("assets/icon.png"),
            title: `⏰ Todo: ${reminder.title}`,
            message: reminder.description || `Follow-up todo is overdue.`,
            priority: 2,
          })
          await chrome.storage.local.set({ [`reminder-shown:${reminder.id}`]: true })
        }
      }
    }
  } catch {}
}

// Schedule alarms on service worker startup
scheduleReminderAlarms()


chrome.alarms.onAlarm.addListener(async (alarm) => {
  // Ribbon maintenance
  if (alarm.name === ALARM_NAME) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (!tab?.id || !tab.url) return
      if (!tab.url.match(SF_OPPORTUNITY_REGEX)) return
      if (panelOpenTabs.has(tab.id)) return

      chrome.scripting
        .executeScript({ target: { tabId: tab.id }, func: injectRibbon })
        .catch(() => {})
    } catch {}
    return
  }

  // Re-sync reminder alarms every 30 minutes
  if (alarm.name === REMINDER_SYNC_ALARM) {
    scheduleReminderAlarms()
    return
  }

  // Individual reminder alarm fires — show Chrome notification
  if (alarm.name.startsWith(REMINDER_ALARM_PREFIX)) {
    const reminderId = alarm.name.slice(REMINDER_ALARM_PREFIX.length)
    // Fetch reminder details from storage cache or just use a generic message
    chrome.notifications.create(`reminder-${reminderId}`, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("assets/icon.png"),
      title: "⏰ Lee Todo",
      message: "You have a follow-up todo due today. Tap to view.",
      priority: 2,
    })
  }
})

// Navigate to /reminders when a reminder notification is clicked
chrome.notifications.onClicked.addListener((notificationId) => {
  if (!notificationId.startsWith("reminder-")) return
  chrome.storage.sync.set({
    [LAST_ROUTE_KEY]: JSON.stringify("/reminders"),
  })
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tabId = tabs[0]?.id
    if (tabId) {
      chrome.sidePanel.open({ tabId }).catch(() => {})
    }
  })
  chrome.notifications.clear(notificationId)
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

  if (message.type === "SYNC_REMINDERS") {
    scheduleReminderAlarms()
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

  if (message.type === "OAUTH_COMPLETE") {
    scheduleReminderAlarms()
    if (sender.tab?.id) {
      chrome.tabs.remove(sender.tab.id).catch(() => {})
    }
  }
})

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (!changes[TOKEN_KEY]) return

  if (changes[TOKEN_KEY].newValue) {
    scheduleReminderAlarms()
  } else {
    clearReminderAlarms()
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
