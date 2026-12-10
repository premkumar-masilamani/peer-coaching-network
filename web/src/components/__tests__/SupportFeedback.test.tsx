// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SupportFeedback } from '../SupportFeedback';
import { USER_ROLE, USER_STATUS } from '../../config';

// @ts-expect-error React act flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { mockGetSupportRequestsForUser } = vi.hoisted(() => ({
  mockGetSupportRequestsForUser: vi.fn().mockResolvedValue([
    {
      id: 'req-1',
      userId: 'u-1',
      userDisplayName: 'User One',
      category: 'General Inquiry',
      subject: 'Question on Sessions',
      status: 'open',
      createdAt: '2026-08-01T00:00:00.000Z',
    },
  ]),
}));

const mockProfile = {
  userId: 'u-1',
  displayName: 'User One',
  userRole: USER_ROLE.USER,
  userStatus: USER_STATUS.ACTIVE,
};

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    profile: mockProfile,
  }),
}));

vi.mock('../../services/firebaseService', () => ({
  getSupportRequestsForUser: mockGetSupportRequestsForUser,
  createSupportRequest: vi.fn().mockResolvedValue('req-2'),
  addMessageToSupportRequest: vi.fn(),
  updateSupportRequestStatus: vi.fn(),
  getSupportMessages: vi.fn().mockResolvedValue([]),
  formatDisplayName: () => 'User One',
}));

describe('SupportFeedback component', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (root && container) {
      act(() => {
        root!.unmount();
      });
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    container = null;
    root = null;
  });

  it('renders ticket list with existing tickets', async () => {
    await act(async () => {
      root!.render(<SupportFeedback />);
    });

    expect(mockGetSupportRequestsForUser).toHaveBeenCalledWith('u-1');
    expect(container?.textContent).toContain('Get Support');
    expect(container?.textContent).toContain('Question on Sessions');
  });

  it('switches to new request view when clicking New Request', async () => {
    await act(async () => {
      root!.render(<SupportFeedback />);
    });

    const newBtn = Array.from(container?.querySelectorAll('button') || []).find((b) =>
      b.textContent?.includes('New Request')
    );

    await act(async () => {
      newBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container?.textContent).toContain('New Support Request');
  });

  it('shows newly created support request immediately in the list after submission', async () => {
    await act(async () => {
      root!.render(<SupportFeedback />);
    });

    const newBtn = Array.from(container?.querySelectorAll('button') || []).find((b) =>
      b.textContent?.includes('New Request')
    );
    await act(async () => {
      newBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const subjectInput = container?.querySelector('#support-subject') as HTMLInputElement;
    const messageInput = container?.querySelector('#support-message') as HTMLTextAreaElement;
    const form = container?.querySelector('form') as HTMLFormElement;

    await act(async () => {
      const nativeInputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      const nativeTextareaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      nativeInputSetter?.call(subjectInput, 'Mobile Calendar Bug');
      subjectInput.dispatchEvent(new Event('input', { bubbles: true }));
      nativeTextareaSetter?.call(messageInput, 'Calendar does not refresh');
      messageInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(container?.textContent).toContain('Get Support');
    expect(container?.textContent).toContain('Mobile Calendar Bug');
  });

  it('reopens a closed ticket without wiping messages or showing Sending...', async () => {
    mockGetSupportRequestsForUser.mockResolvedValueOnce([
      {
        id: 'req-closed',
        userId: 'u-1',
        userDisplayName: 'User One',
        category: 'Report Bugs',
        subject: 'Closed Bug',
        status: 'closed',
        createdAt: '2026-08-01T00:00:00.000Z',
      },
    ]);

    await act(async () => {
      root!.render(<SupportFeedback />);
    });

    const closedFilterBtn = Array.from(container?.querySelectorAll('button') || []).find(
      (b) => b.textContent?.trim().toLowerCase() === 'closed'
    );
    await act(async () => {
      closedFilterBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const ticketCard = container?.querySelector('[role="button"]');
    await act(async () => {
      ticketCard?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const reopenBtn = Array.from(container?.querySelectorAll('button') || []).find((b) =>
      b.textContent?.includes('Reopen Request')
    );
    expect(reopenBtn).toBeTruthy();

    await act(async () => {
      reopenBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container?.textContent).toContain('Status: Open');
    expect(container?.textContent).toContain('Mark as Closed');
    expect(container?.textContent).not.toContain('Loading thread messages...');
    expect(container?.textContent).not.toContain('Sending...');
  });
});
