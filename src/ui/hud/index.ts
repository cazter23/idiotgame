import { auditorHudPlugin } from './auditor-hud';
import { coopHudPlugin } from './coop-hud';
import { doubleBookingHudPlugin } from './double-booking-hud';
import { friendHudPlugin } from './friend-hud';
import { registerHudModePlugin } from './mode-plugin';
import { sprintHudPlugin } from './sprint-hud';

registerHudModePlugin(sprintHudPlugin);
// The ownership badge precedes the readiness dots inside each slot.
registerHudModePlugin(coopHudPlugin);
// The race strip precedes the shared match banner in the root.
registerHudModePlugin(doubleBookingHudPlugin);
registerHudModePlugin(auditorHudPlugin);
registerHudModePlugin(friendHudPlugin);
