import React, { useState } from 'react';
import {
  Briefcase, ShoppingBag, Zap, Tag, Radio, QrCode, X,
  Plus, Trash2, Send, Copy, CheckCircle2, Clock,
} from 'lucide-react';

export default function BusinessSuiteModal({
  open,
  onClose,
  state,
  setState,
  chats,
  activeChatId,
  userHandle,
  onSendCatalogItem,
  onSendBroadcast,
}) {
  const [tab, setTab] = useState('profile'); // profile | catalog | replies | labels | broadcast
  const [newItem, setNewItem] = useState({ title: '', price: '', currency: 'PKR', description: '' });
  const [newQr, setNewQr] = useState({ shortcut: '', text: '' });
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#059669');
  const [broadcastName, setBroadcastName] = useState('');
  const [broadcastRecipients, setBroadcastRecipients] = useState(['SBF Global Team']);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  if (!open) return null;

  const bp = state.businessProfile;
  const shareUrl = `https://ummah-sync.space/chat/${encodeURIComponent(userHandle || 'sbf-desk')}?text=${encodeURIComponent('As-salamu alaykum! I would like to inquire.')}`;

  const handleAddCatalogItem = (e) => {
    e.preventDefault();
    if (!newItem.title.trim()) return;
    const item = {
      id: `cat-${Date.now()}`,
      title: newItem.title.trim(),
      price: newItem.price.trim() || '0',
      currency: newItem.currency || 'PKR',
      description: newItem.description.trim() || 'Available via Ummah Sync Business Catalog.',
      available: true,
    };
    setState((prev) => ({ ...prev, catalog: [item, ...prev.catalog] }));
    setNewItem({ title: '', price: '', currency: 'PKR', description: '' });
    setFeedback(`Added "${item.title}" to your catalog.`);
  };

  const handleAddQuickReply = (e) => {
    e.preventDefault();
    const rawSc = newQr.shortcut.trim();
    if (!rawSc || !newQr.text.trim()) return;
    const shortcut = rawSc.startsWith('/') ? rawSc.toLowerCase() : `/${rawSc.toLowerCase()}`;
    setState((prev) => ({
      ...prev,
      quickReplies: [{ id: `qr-${Date.now()}`, shortcut, text: newQr.text.trim() }, ...prev.quickReplies],
    }));
    setNewQr({ shortcut: '', text: '' });
    setFeedback(`Saved Quick Reply ${shortcut}. Type "${shortcut}" in any chat!`);
  };

  const handleAddLabel = (e) => {
    e.preventDefault();
    if (!newLabelName.trim()) return;
    setState((prev) => ({
      ...prev,
      labels: [...prev.labels, { id: `lbl-${Date.now()}`, name: newLabelName.trim(), color: newLabelColor }],
    }));
    setNewLabelName('');
    setFeedback('Label created.');
  };

  const toggleChatLabel = (labelId) => {
    setState((prev) => {
      const current = prev.chatLabels[activeChatId] || [];
      const next = current.includes(labelId) ? current.filter((x) => x !== labelId) : [...current, labelId];
      return { ...prev, chatLabels: { ...prev.chatLabels, [activeChatId]: next } };
    });
  };

  const handleDispatchBroadcast = (e) => {
    e.preventDefault();
    if (!broadcastMessage.trim() || broadcastRecipients.length === 0) return;
    if (broadcastName.trim()) {
      setState((prev) => ({
        ...prev,
        broadcastLists: [
          { id: `bc-${Date.now()}`, name: broadcastName.trim(), recipients: [...broadcastRecipients] },
          ...prev.broadcastLists,
        ],
      }));
    }
    onSendBroadcast(broadcastRecipients, broadcastMessage.trim());
    setBroadcastMessage('');
    setBroadcastName('');
    setFeedback(`Broadcast delivered to ${broadcastRecipients.length} chat(s).`);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet superset-modal" data-testid="business-suite-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header settings-header">
          <span className="settings-header-icon"><Briefcase size={19} /></span>
          <div style={{ flex: 1 }}>
            <h3>Business &amp; Organization Suite</h3>
            <p className="feature-modal-sub">Catalog, Quick Replies (/), Auto-Replies, CRM Labels &amp; Broadcasts</p>
          </div>
          <button type="button" className="feature-close-btn" aria-label="Close Business Suite" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="settings-tabs" role="tablist">
          {[
            ['profile', 'Profile & Auto-Reply', Briefcase],
            ['catalog', 'Catalog', ShoppingBag],
            ['replies', 'Quick Replies', Zap],
            ['labels', 'CRM Labels', Tag],
            ['broadcast', 'Broadcasts & Link', Radio],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              data-testid={`biz-tab-${id}`}
              className={`settings-tab ${tab === id ? 'active' : ''}`}
              onClick={() => { setTab(id); setFeedback(''); }}
            >
              <Icon size={14} /><span>{label}</span>
            </button>
          ))}
        </div>

        <div className="modal-body settings-body">
          {feedback && (
            <div className="superset-feedback" role="status" data-testid="biz-feedback">
              <CheckCircle2 size={15} /> <span>{feedback}</span>
            </div>
          )}

          {/* TAB 1: BUSINESS PROFILE & GREETING/AWAY AUTO-REPLIES */}
          {tab === 'profile' && (
            <div className="superset-stack" data-testid="biz-panel-profile">
              <input
                aria-label="Business name"
                className="modal-input"
                placeholder="Business / Mosque / Organization Name"
                value={bp.name}
                onChange={(e) => setState((p) => ({ ...p, businessProfile: { ...p.businessProfile, name: e.target.value } }))}
              />
              <input
                aria-label="Business category"
                className="modal-input"
                placeholder="Category (e.g. Mosque, School, Halal Store, Consultancy)"
                value={bp.category}
                onChange={(e) => setState((p) => ({ ...p, businessProfile: { ...p.businessProfile, category: e.target.value } }))}
              />
              <input
                aria-label="Business hours"
                className="modal-input"
                placeholder="Operating Hours"
                value={bp.hours}
                onChange={(e) => setState((p) => ({ ...p, businessProfile: { ...p.businessProfile, hours: e.target.value } }))}
              />

              <div className="superset-card">
                <label className="superset-check">
                  <input
                    type="checkbox"
                    data-testid="biz-greeting-toggle"
                    checked={bp.greetingEnabled}
                    onChange={(e) => setState((p) => ({ ...p, businessProfile: { ...p.businessProfile, greetingEnabled: e.target.checked } }))}
                  />
                  <strong>Automated Greeting Message</strong>
                </label>
                <textarea
                  className="modal-input"
                  rows={2}
                  value={bp.greetingText}
                  onChange={(e) => setState((p) => ({ ...p, businessProfile: { ...p.businessProfile, greetingText: e.target.value } }))}
                />
              </div>

              <div className="superset-card">
                <label className="superset-check">
                  <input
                    type="checkbox"
                    data-testid="biz-away-toggle"
                    checked={bp.awayEnabled}
                    onChange={(e) => setState((p) => ({ ...p, businessProfile: { ...p.businessProfile, awayEnabled: e.target.checked } }))}
                  />
                  <strong><Clock size={14} /> Away Auto-Responder</strong>
                </label>
                <textarea
                  className="modal-input"
                  rows={2}
                  value={bp.awayText}
                  onChange={(e) => setState((p) => ({ ...p, businessProfile: { ...p.businessProfile, awayText: e.target.value } }))}
                />
              </div>
              <button type="button" className="modal-btn" onClick={() => setFeedback('Business profile & auto-reply rules saved.')}>
                Save Business Profile
              </button>
            </div>
          )}

          {/* TAB 2: PRODUCT & SERVICE CATALOG */}
          {tab === 'catalog' && (
            <div className="superset-stack" data-testid="biz-panel-catalog">
              <form onSubmit={handleAddCatalogItem} className="superset-card">
                <strong><Plus size={14} /> Add Product or Service</strong>
                <input
                  className="modal-input"
                  data-testid="catalog-title-input"
                  placeholder="Item or service title"
                  value={newItem.title}
                  onChange={(e) => setNewItem((v) => ({ ...v, title: e.target.value }))}
                  required
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="modal-input"
                    data-testid="catalog-price-input"
                    placeholder="Price (e.g. 2500)"
                    value={newItem.price}
                    onChange={(e) => setNewItem((v) => ({ ...v, price: e.target.value }))}
                  />
                  <select
                    className="modal-input"
                    style={{ maxWidth: 110 }}
                    value={newItem.currency}
                    onChange={(e) => setNewItem((v) => ({ ...v, currency: e.target.value }))}
                  >
                    <option value="PKR">PKR</option>
                    <option value="USD">USD</option>
                    <option value="SAR">SAR</option>
                    <option value="AED">AED</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>
                <input
                  className="modal-input"
                  placeholder="Short description"
                  value={newItem.description}
                  onChange={(e) => setNewItem((v) => ({ ...v, description: e.target.value }))}
                />
                <button type="submit" className="modal-btn" data-testid="catalog-add-btn">Add to Catalog</button>
              </form>

              <div className="superset-list">
                {state.catalog.map((item) => (
                  <div key={item.id} className="superset-item-card" data-testid={`catalog-item-${item.id}`}>
                    <div style={{ flex: 1 }}>
                      <strong>{item.title}</strong>
                      <div className="superset-price">{Number(item.price) > 0 ? `${item.currency} ${item.price}` : 'Free'}</div>
                      <p>{item.description}</p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: '0.4rem 0.7rem', fontSize: '0.78rem' }}
                        data-testid={`send-catalog-${item.id}`}
                        onClick={() => {
                          onSendCatalogItem(item);
                          onClose();
                        }}
                      >
                        <Send size={13} /> Send to Chat
                      </button>
                      <button
                        type="button"
                        className="btn-danger-sm"
                        onClick={() => setState((p) => ({ ...p, catalog: p.catalog.filter((c) => c.id !== item.id) }))}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: QUICK REPLIES (/shortcut) */}
          {tab === 'replies' && (
            <div className="superset-stack" data-testid="biz-panel-replies">
              <form onSubmit={handleAddQuickReply} className="superset-card">
                <strong>Create Quick Reply Shortcut</strong>
                <input
                  className="modal-input"
                  data-testid="qr-shortcut-input"
                  placeholder="Shortcut (e.g. /pricing or /jummah)"
                  value={newQr.shortcut}
                  onChange={(e) => setNewQr((v) => ({ ...v, shortcut: e.target.value }))}
                  required
                />
                <textarea
                  className="modal-input"
                  data-testid="qr-text-input"
                  rows={2}
                  placeholder="Full reply message..."
                  value={newQr.text}
                  onChange={(e) => setNewQr((v) => ({ ...v, text: e.target.value }))}
                  required
                />
                <button type="submit" className="modal-btn" data-testid="qr-add-btn">Save Quick Reply</button>
              </form>

              <div className="superset-list">
                {state.quickReplies.map((qr) => (
                  <div key={qr.id} className="superset-item-card">
                    <div style={{ flex: 1 }}>
                      <code className="superset-code">{qr.shortcut}</code>
                      <p>{qr.text}</p>
                    </div>
                    <button
                      type="button"
                      className="btn-danger-sm"
                      onClick={() => setState((p) => ({ ...p, quickReplies: p.quickReplies.filter((x) => x.id !== qr.id) }))}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: CRM LABELS */}
          {tab === 'labels' && (
            <div className="superset-stack" data-testid="biz-panel-labels">
              <div className="superset-card">
                <strong>Assign Labels to Active Chat: {activeChatId}</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                  {state.labels.map((lbl) => {
                    const assigned = (state.chatLabels[activeChatId] || []).includes(lbl.id);
                    return (
                      <button
                        key={lbl.id}
                        type="button"
                        data-testid={`assign-label-${lbl.id}`}
                        onClick={() => toggleChatLabel(lbl.id)}
                        className="superset-label-pill"
                        style={{
                          background: assigned ? lbl.color : '#f8fafc',
                          color: assigned ? '#ffffff' : '#0f172a',
                          borderColor: lbl.color,
                        }}
                      >
                        <Tag size={12} /> {lbl.name} {assigned ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleAddLabel} className="superset-card">
                <strong>Create Custom Label</strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="modal-input"
                    placeholder="Label name (e.g. Paid, Urgent)"
                    value={newLabelName}
                    onChange={(e) => setNewLabelName(e.target.value)}
                  />
                  <input
                    type="color"
                    aria-label="Label color"
                    value={newLabelColor}
                    onChange={(e) => setNewLabelColor(e.target.value)}
                    style={{ width: 46, height: 40, border: 'none', background: 'none', cursor: 'pointer' }}
                  />
                </div>
                <button type="submit" className="modal-btn">Add Label</button>
              </form>
            </div>
          )}

          {/* TAB 5: BROADCAST LISTS & SHORT INVITE LINK */}
          {tab === 'broadcast' && (
            <div className="superset-stack" data-testid="biz-panel-broadcast">
              <form onSubmit={handleDispatchBroadcast} className="superset-card">
                <strong><Radio size={14} /> Send Multi-Chat Broadcast</strong>
                <input
                  className="modal-input"
                  placeholder="Optional list name (e.g. Ramadan Donors)"
                  value={broadcastName}
                  onChange={(e) => setBroadcastName(e.target.value)}
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {chats.filter((c) => c.type !== 'ai').map((c) => {
                    const selected = broadcastRecipients.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setBroadcastRecipients((prev) =>
                            prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                          )
                        }
                        className="superset-label-pill"
                        style={{
                          background: selected ? '#059669' : '#f8fafc',
                          color: selected ? '#ffffff' : '#0f172a',
                          borderColor: '#059669',
                        }}
                      >
                        {c.name} {selected ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  className="modal-input"
                  data-testid="broadcast-message-input"
                  rows={2}
                  placeholder="Write your announcement to send to all selected chats..."
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  required
                />
                <button type="submit" className="modal-btn" data-testid="broadcast-send-btn">
                  <Send size={14} /> Send Broadcast ({broadcastRecipients.length} selected)
                </button>
              </form>

              <div className="superset-card">
                <strong><QrCode size={14} /> Direct Click-to-Chat Invite Link</strong>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#475569' }}>
                  Share this link anywhere so people can message you in one tap without saving your number:
                </p>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input readOnly className="modal-input" value={shareUrl} data-testid="biz-short-link" />
                  <button
                    type="button"
                    className="btn-outline-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrl).catch(() => {});
                      setFeedback('Direct chat link copied!');
                    }}
                  >
                    <Copy size={14} /> Copy
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
