import { restoreRegistration } from './browser'

const restore = () => { void restoreRegistration().catch(() => undefined) }

chrome.runtime.onInstalled.addListener(restore)
chrome.permissions.onRemoved.addListener(restore)
