import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFocusRefresh } from '../hooks/useFocusRefresh';
import { 
  getSupportRequestsForUser, 
  createSupportRequest, 
  addMessageToSupportRequest, 
  updateSupportRequestStatus,
  getSupportMessages,
  type SupportRequest,
  type SupportMessage
} from '../services/firebaseService';
import { formatDisplayName } from '../services/firebaseService';
import { SUPPORT_CATEGORIES, type SupportCategory, INPUT_LIMITS, SUPPORT_STATUS, type SupportStatus, USER_ROLE, USER_MESSAGES } from '../config';
import { MessageSquare, Plus, Send, ChevronLeft, LifeBuoy, Tag, Type, AlignLeft, CheckCircle, Circle } from 'lucide-react';
import { activateOnEnterOrSpace } from '../utils/keyboardNavigation';
import { collectValidationErrors, clearFieldError, type FormErrors } from '../utils/formValidation';

interface SupportFeedbackProps {
  // Incremented by the parent each time the Support tab is re-clicked while
  // active; a change resets this view back to the ticket list.
  reclickNonce?: number;
}

export const SupportFeedback: React.FC<SupportFeedbackProps> = ({ reclickNonce }) => {
  const { profile } = useAuth();
  const [tickets, setTickets] = useState<SupportRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [filter, setFilter] = useState<'all' | SupportStatus>(SUPPORT_STATUS.OPEN);
  
  const [view, setView] = useState<'list' | 'detail' | 'new'>('list');
  const [selectedTicket, setSelectedTicket] = useState<SupportRequest | null>(null);

  // New Request Form State
  const [category, setCategory] = useState<SupportCategory>(SUPPORT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  
  // Reply State
  const [replyText, setReplyText] = useState('');

  // Validation errors for the new-request form
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const dismissError = (key: string) => setFormErrors(prev => clearFieldError(prev, key));
  const isAdmin = profile?.userRole === USER_ROLE.ADMIN;

  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const loadMessages = useCallback(async (requestId: string, silent = false) => {
    if (!silent) setLoadingMessages(true);
    try {
      const msgs = await getSupportMessages(requestId);
      setMessages(msgs);
    } catch (err) {
      console.error('Failed to load messages', err);
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  const loadTickets = useCallback(async () => {
    if (!profile) return;
    try {
      const data = await getSupportRequestsForUser(profile.userId);
      setTickets(data);
      if (selectedTicket) {
        const updated = data.find(t => t.id === selectedTicket.id);
        if (updated) {
          setSelectedTicket(updated);
          await loadMessages(selectedTicket.id, true);
        } else {
          setSelectedTicket(null);
          setView('list');
          setMessages([]);
        }
      }
    } catch (err) {
      console.error('Failed to load support requests', err);
    } finally {
      setLoading(false);
    }
  }, [profile, selectedTicket, loadMessages]);

  useFocusRefresh(loadTickets);

  const profileUserId = profile?.userId;
  useEffect(() => {
    if (!profileUserId) return;
    (async () => {
      await loadTickets();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileUserId]);

  // Reset to the ticket list when the Support tab is re-clicked while active.
  // Driven by a parent-supplied nonce (prop) rather than a global window event.
  // reclickNonce starts at 0 and only the parent increments it, so this never
  // fires on initial mount.
  const isInitialReclick = useRef(true);
  useEffect(() => {
    if (isInitialReclick.current) {
      isInitialReclick.current = false;
      return;
    }
    setView('list');
    setSelectedTicket(null);
    setMessages([]);
  }, [reclickNonce]);

  const handleCreateRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      setFormErrors(collectValidationErrors(form));
      return;
    }
    setFormErrors({});
    if (!profile || !subject.trim() || !message.trim()) return;

    setSubmitting(true);
    setSubmitError(null);
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();
    const displayName = formatDisplayName(profile);
    try {
      const requestId = await createSupportRequest(
        profile.userId,
        displayName,
        category,
        trimmedSubject,
        trimmedMessage,
        isAdmin
      );
      const createdTicket: SupportRequest = {
        id: requestId,
        userId: profile.userId,
        userDisplayName: displayName,
        category,
        subject: trimmedSubject,
        status: SUPPORT_STATUS.OPEN,
        createdAt: new Date().toISOString(),
      };
      setTickets(prev => [createdTicket, ...prev.filter(t => t.id !== requestId)]);
      setFilter(prev => (prev === SUPPORT_STATUS.CLOSED ? SUPPORT_STATUS.OPEN : prev));
      setSubject('');
      setMessage('');
      setView('list');

      try {
        const freshTickets = await getSupportRequestsForUser(profile.userId);
        const hasCreated = freshTickets.some(t => t.id === requestId);
        setTickets(hasCreated ? freshTickets : [createdTicket, ...freshTickets]);
      } catch (refreshErr) {
        console.error('Failed to refresh support requests after create', refreshErr);
      }
    } catch (err) {
      console.error('Failed to create request', err);
      setSubmitError(USER_MESSAGES.SUPPORT.CREATE_FAILED);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!selectedTicket) return;
    setTogglingStatus(true);
    setSubmitError(null);
    try {
      const newStatus = selectedTicket.status === SUPPORT_STATUS.OPEN ? SUPPORT_STATUS.CLOSED : SUPPORT_STATUS.OPEN;
      await updateSupportRequestStatus(selectedTicket.id, newStatus);
      setSelectedTicket(prev => prev ? { ...prev, status: newStatus } : null);
      setTickets(prev => prev.map(t => t.id === selectedTicket.id ? { ...t, status: newStatus } : t));
    } catch (err) {
      console.error('Failed to update status', err);
      setSubmitError(USER_MESSAGES.SUPPORT.STATUS_UPDATE_FAILED);
    } finally {
      setTogglingStatus(false);
    }
  };

  const filteredTickets = tickets.filter(ticket => {
    if (filter === 'all') return true;
    return ticket.status === filter;
  });

  const handleSendReply = async () => {
    if (!profile || !selectedTicket || !replyText.trim()) return;
    const trimmedReply = replyText.trim();
    const displayName = formatDisplayName(profile);
    setSubmitting(true);
    setSubmitError(null);
    try {
      await addMessageToSupportRequest(
        selectedTicket.id,
        profile.userId,
        displayName,
        isAdmin,
        trimmedReply
      );
      const optimisticMsg: SupportMessage = {
        id: `temp-${Date.now()}`,
        senderId: profile.userId,
        senderName: displayName,
        senderRole: isAdmin ? USER_ROLE.ADMIN : USER_ROLE.USER,
        content: trimmedReply,
        createdAt: new Date().toISOString(),
      };
      setMessages(prev => [...prev, optimisticMsg]);
      setSelectedTicket(prev => prev ? { ...prev, status: SUPPORT_STATUS.OPEN } : null);
      setTickets(prev => prev.map(t => t.id === selectedTicket.id ? { ...t, status: SUPPORT_STATUS.OPEN } : t));
      setReplyText('');
      void loadMessages(selectedTicket.id, true);
    } catch (err) {
      console.error('Failed to send reply', err);
      setSubmitError(USER_MESSAGES.SUPPORT.REPLY_FAILED);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && tickets.length === 0) {
    return (
      <div style={{ padding: '24px', color: 'var(--text-secondary)' }}>
        Loading support requests...
      </div>
    );
  }

  return (
    <div style={{ padding: '24px', maxWidth: '800px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Header Area */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {view === 'list' && <><LifeBuoy size={24} /> Get Support</>}
          {view === 'new' && <><Plus size={24} /> New Support Request</>}
          {view === 'detail' && selectedTicket && <><MessageSquare size={24} /> {selectedTicket.subject}</>}
        </h2>
        
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {view === 'list' && (
            <div style={{ display: 'flex', background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden', marginRight: '8px' }}>
              {(['all', SUPPORT_STATUS.OPEN, SUPPORT_STATUS.CLOSED] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  style={{
                    padding: '6px 12px',
                    border: 'none',
                    background: filter === f ? 'hsl(var(--primary))' : 'transparent',
                    color: filter === f ? '#fff' : 'hsl(var(--text-secondary))',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                    borderRadius: '6px'
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
          {view !== 'list' && (
            <button 
              className="btn btn-secondary" 
              onClick={() => { setView('list'); setSelectedTicket(null); setSubmitError(null); }}
            >
              <ChevronLeft size={16} /> Back
            </button>
          )}
          {view === 'list' && (
            <button 
              className="btn btn-primary" 
              onClick={() => { setSubmitError(null); setView('new'); }}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> New Request
            </button>
          )}
        </div>
      </div>

      {/* New Request Form */}
      {view === 'new' && (
        <form noValidate onSubmit={handleCreateRequest} style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '16px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="support-category">
              <Tag size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
              Category
            </label>
            <select 
              id="support-category"
              className="input-field" 
              value={category} 
              onChange={e => setCategory(e.target.value as SupportCategory)}
            >
              {SUPPORT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="support-subject">
              <Type size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
              Subject
            </label>
            <input
              id="support-subject"
              className={`input-field${formErrors['support-subject'] ? ' input-error' : ''}`}
              placeholder="Briefly describe your issue or request"
              value={subject}
              onChange={e => { setSubject(e.target.value); dismissError('support-subject'); }}
              required
              maxLength={INPUT_LIMITS.SUPPORT_SUBJECT}
            />
            {formErrors['support-subject'] && (
              <span className="form-error-text">{formErrors['support-subject']}</span>
            )}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="support-message">
              <AlignLeft size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
              Message Details
            </label>
            <textarea
              id="support-message"
              className={`input-field${formErrors['support-message'] ? ' input-error' : ''}`}
              placeholder="Provide as much detail as possible..."
              rows={6}
              value={message}
              onChange={e => { setMessage(e.target.value); dismissError('support-message'); }}
              maxLength={INPUT_LIMITS.SUPPORT_MESSAGE}
              required
            />
            {formErrors['support-message'] && (
              <span className="form-error-text">{formErrors['support-message']}</span>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
            <span style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>
              {message.length} / {INPUT_LIMITS.SUPPORT_MESSAGE} characters
            </span>
            <button type="submit" className="btn btn-primary" disabled={submitting || !subject.trim() || !message.trim() || message.length > INPUT_LIMITS.SUPPORT_MESSAGE}>
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
          {submitError && (
            <p className="form-error-text" role="alert" style={{ margin: 0 }}>
              {submitError}
            </p>
          )}
        </form>
      )}

      {/* Detail Thread View */}
      {view === 'detail' && selectedTicket && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* User Controls */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button 
              type="button"
              onClick={handleToggleStatus}
              disabled={togglingStatus}
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              {selectedTicket.status === SUPPORT_STATUS.OPEN ? <CheckCircle size={16} color="hsl(var(--success))" /> : <Circle size={16} />}
              {togglingStatus
                ? 'Updating...'
                : selectedTicket.status === SUPPORT_STATUS.OPEN
                  ? 'Mark as Closed'
                  : 'Reopen Request'}
            </button>
          </div>
          
          {/* Thread Header */}
          <div style={{ background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '16px' }}>
            <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              <strong>Category:</strong> {selectedTicket.category} &nbsp;|&nbsp; 
              <strong>Status:</strong> {selectedTicket.status === SUPPORT_STATUS.OPEN ? 'Open' : 'Closed'} &nbsp;|&nbsp; 
              <strong>Created:</strong> {new Date(selectedTicket.createdAt).toLocaleDateString()}
            </div>
          </div>
          
          {/* Messages */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '16px' }}>
            {loadingMessages && messages.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)' }}>Loading thread messages...</div>
            ) : (
              messages.map((msg) => {
                const isMe = msg.senderId === profile?.userId;
                const isAdmin = msg.senderRole === 'admin';
                return (
                  <div key={msg.id} style={{ 
                    alignSelf: isMe ? 'flex-end' : 'flex-start',
                    maxWidth: '80%',
                    background: 'var(--card-bg)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      <strong>{isMe ? 'You' : msg.senderName} {isAdmin && '(Admin)'}</strong>
                      <span>{new Date(msg.createdAt).toLocaleString()}</span>
                    </div>
                    <div style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: '1.5' }}>
                      {msg.content}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Reply Box */}
          <div style={{ background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {selectedTicket.status === SUPPORT_STATUS.CLOSED && (
              <div style={{ fontSize: '0.875rem', color: 'var(--warning)', fontWeight: 600, marginBottom: '4px' }}>
                This ticket is marked as Closed. Sending a reply will automatically reopen it.
              </div>
            )}
            <textarea 
              className="input-field" 
              placeholder="Type a reply..." 
              rows={4}
              value={replyText}
              onChange={e => setReplyText(e.target.value)}
              maxLength={INPUT_LIMITS.SUPPORT_MESSAGE}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: 'hsl(var(--text-muted))' }}>
                {replyText.length} / {INPUT_LIMITS.SUPPORT_MESSAGE} characters
              </span>
              <button 
                className="btn btn-primary" 
                onClick={handleSendReply}
                disabled={submitting || !replyText.trim() || replyText.length > INPUT_LIMITS.SUPPORT_MESSAGE}
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <Send size={16} /> {submitting ? 'Sending...' : 'Send Reply'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* List View */}
      {view === 'list' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {filteredTickets.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 24px', background: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: '12px', color: 'var(--text-muted)' }}>
              <LifeBuoy size={48} style={{ opacity: 0.2, marginBottom: '16px' }} />
              <p style={{ margin: 0 }}>No support requests found.</p>
            </div>
          ) : (
            filteredTickets.map(ticket => {
              const openTicket = async () => {
                setSelectedTicket(ticket);
                setView('detail');
                await loadMessages(ticket.id);
              };
              return (
              // role="button" rather than a real <button>: the card contains an
              // <h4>, which is not valid inside a button.
              <div
                key={ticket.id}
                className="glass-panel glass-panel-interactive"
                role="button"
                tabIndex={0}
                style={{
                  padding: '16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
                onClick={openTicket}
                onKeyDown={activateOnEnterOrSpace(openTicket)}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span className={`badge badge-${ticket.status}`} style={{ padding: '2px 6px', fontSize: '0.7rem' }}>
                      {ticket.status === SUPPORT_STATUS.OPEN ? 'Open' : 'Closed'}
                    </span>
                    <h4 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1rem' }}>{ticket.subject}</h4>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                    {ticket.category} &nbsp;·&nbsp; Created {new Date(ticket.createdAt).toLocaleString()}
                  </div>
                </div>
                <ChevronLeft size={20} color="var(--text-muted)" style={{ transform: 'rotate(180deg)' }} />
              </div>
              );
            })
          )}
        </div>
      )}

    </div>
  );
};
