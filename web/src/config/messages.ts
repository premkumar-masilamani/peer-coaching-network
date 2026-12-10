/**
 * Centralized registry of all user-facing validation errors, alerts,
 * toasts, and modal descriptions to eliminate magic strings in UI files.
 */
export const USER_MESSAGES = {
  TOASTS: {
    CANCEL_SESSION_FAILED: 'Could not cancel this session. Please try again in a moment.',
  },
  SYSTEM: {
    SOMETHING_WENT_WRONG: 'Something went wrong',
    UNEXPECTED_ERROR_RELOAD: 'We ran into a small problem. Refreshing the page usually fixes it.',
    RELOAD_BUTTON: 'Refresh Page',
    CONFIG_ERROR_TITLE: 'Unable to start the website',
    CONFIG_ERROR_DESC: 'The website needs a quick setup fix before it can open. Please contact support for help.',
  },
  AUTH: {
    INVALID_GOOGLE_SIGNIN: 'We could not get your name or email from Google. Please try signing in again.',
    LOGIN_TITLE: 'Welcome Back',
    LOGIN_SUBTITLE: 'Sign in to access your coaching sessions, schedule, and peer matches.',
    SIGN_IN_GOOGLE: 'Sign In with Google',
    CALENDAR_PERMISSION_NOTICE: 'We connect with your Google Calendar to automatically add sessions and create Google Meet links.',
    LEARN_MORE_LINK: 'Learn more about Peer Coaching Network',
  },
  CALENDAR: {
    EXPIRED_BANNER_TITLE: 'Google Calendar session expired',
    EXPIRED_BANNER_DESC: 'Reconnect your Google Calendar to keep your schedule synchronized and book sessions.',
    RECONNECT_BTN: 'Reconnect Google Calendar',
    RECONNECTING_BTN: 'Reconnecting...',
    RECONNECT_SUCCESS: 'Google Calendar reconnected successfully!',
  },
  AVAILABILITY: {
    VALIDATION_INVALID_TIMES: 'Please make sure every time slot has both a start and finish time.',
    VALIDATION_TIME_ORDER: 'The finish time must be after the start time.',
    SAVE_FAILED: 'Could not save your available hours. Please try again.',
    SAVE_SUCCESS: 'Your available hours have been saved!',
  },
  PROFILE: {
    SAVE_FAILED: 'Could not update your profile. Please try again.',
    SAVE_SUCCESS: 'Your profile has been updated!',
  },
  BOOKING: {
    TOPIC_REQUIRED: 'Please write what you would like to discuss before booking.',
    CALENDAR_CONNECTION_REQUIRED: 'Please reconnect your Google Calendar to continue.',
    GOOGLE_CALENDAR_EXPIRED: 'Your Google Calendar is disconnected. Please reconnect it to continue.',
  },
  SUPPORT: {
    CREATE_FAILED: 'Could not submit your support request. Please try again.',
    REPLY_FAILED: 'Could not send your reply. Please try again.',
    STATUS_UPDATE_FAILED: 'Could not update the request status. Please try again.',
  },
  MODALS: {
    CANCEL_SESSION: {
      TITLE: 'Cancel this session?',
      DESCRIPTION: 'Are you sure? This will take the meeting off your Google Calendar and open the time slot for others.',
      CONFIRM: 'Yes, Cancel Session',
      CANCEL: 'Keep Session',
      CANCELLING: 'Cancelling...',
    },
    CALENDAR_CONNECTION: {
      TITLE: 'Connect Your Google Calendar',
      DESCRIPTION: 'To book and manage sessions, please connect your Google Calendar. This lets us automatically add meetings to your Google Calendar.',
      CONNECT: 'Connect Google Calendar',
      CONNECTING: 'Connecting...',
    },
    REVIEW_CHANGES: {
      TITLE: 'Review Your Changes',
      CONFIRM: 'Save Changes',
      DISCARD: 'Undo Changes',
      CANCEL: 'Go Back',
      NO_CHANGES: 'You have not made any changes yet.',
    },
    SESSION_DETAILS: {
      TITLE: 'Session Details',
      MEET_PENDING: 'Creating your video link...',
      JOIN_MEET: 'Join Video Call',
      CLOSE: 'Close',
    },
  },
} as const;

export type UserMessages = typeof USER_MESSAGES;
