import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase, ShoppingBag, Zap, Tag, Radio, QrCode, X,
  Plus, Trash2, Send, Copy, CheckCircle2, Clock, Bot, Sparkles, CreditCard, BookOpen, ShieldCheck,
} from 'lucide-react';
import { streamPakLlmChat } from '../../services/pakLlm';
import PasskeyStepUpModal from '../auth/PasskeyStepUpModal';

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
  const [tab, setTab] = useState('aiAgent'); // aiAgent | profile | catalog | replies | labels | broadcast
  const [newItem, setNewItem] = useState({ title: '', price: '', currency: 'PKR', description: '' });
  const [newQr, setNewQr] = useState({ shortcut: '', text: '' });
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('#059669');
  const [broadcastName, setBroadcastName] = useState('');
  const [broadcastRecipients, setBroadcastRecipients] = useState(['SBF Global Team']);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  // Pak-LLM Business AI Agent Trainer & Live Sandbox state
  const [newKb, setNewKb] = useState({ title: '', content: '' });
  const [testInput, setTestInput] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testMessages, setTestMessages] = useState([]);
  const [showOrgVerifyStepUp, setShowOrgVerifyStepUp] = useState(false);

  if (!open) return null;

  const bp = state.businessProfile;
  const agent = state.aiAgent || {
    enabled: true,
    agentName: 'SBF Business AI Agent',
    tone: 'friendly',
    welcomeMessage: 'As-salamu alaykum! How can our business help you today?',
    instructions: 'Answer customer questions politely using our business profile, catalog, and knowledge base.',
    includeCatalog: true,
    autoAnswerInChats: true,
    handoffKeyword: 'human',
    knowledgeBase: [],
  };
  const shareUrl = `https://ummah-sync.space/chat/${encodeURIComponent(userHandle || 'sbf-desk')}?text=${encodeURIComponent('As-salamu alaykum! I would like to inquire.')}`;

  const updateAgent = (patch) => {
    setState((prev) => ({
      ...prev,
      aiAgent: { ...(prev.aiAgent || agent), ...patch },
    }));
  };

  const handleAddKb = (e) => {
    e.preventDefault();
    if (!newKb.title.trim() || !newKb.content.trim()) return;
    const entry = { id: `kb-${Date.now()}`, title: newKb.title.trim(), content: newKb.content.trim() };
    updateAgent({ knowledgeBase: [entry, ...(agent.knowledgeBase || [])] });
    setNewKb({ title: '', content: '' });
    setFeedback(`Added "${entry.title}" to your Pak-LLM AI Agent knowledge base.`);
  };

  const handleTestAgent = async (queryOverride) => {
    const q = (typeof queryOverride === 'string' ? queryOverride : testInput).trim();
    if (!q || testBusy) return;
    setTestInput('');
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: q };
    setTestMessages((prev) => [...prev, userMsg]);
    setTestBusy(true);

    const catalogText = agent.includeCatalog && state.catalog?.length
      ? state.catalog.map((c) => `- ${c.title}: ${c.currency} ${c.price} (${c.description})`).join('\n')
      : 'No catalog items shared.';
    const kbText = (agent.knowledgeBase || [])
      .map((k) => `[${k.title}]: ${k.content}`)
      .join('\n');

    const systemPrompt = [
      `You are "${agent.agentName}", the official Pak-LLM Business Customer Support AI Agent for "${bp.name}" (${bp.category}).`,
      `Business Hours: ${bp.hours}. Location: ${bp.address}. Website: ${bp.website}.`,
      `Response Tone: ${agent.tone}.`,
      `Custom Business Guidelines: ${agent.instructions}`,
      `Catalog:\n${catalogText}`,
      `Trained Knowledge Base:\n${kbText || 'None provided.'}`,
      `Answer the customer clearly, concisely, and accurately based only on the business information above.`,
    ].join('\n\n');

    const botMsgId = `b-${Date.now() + 1}`;
    setTestMessages((prev) => [...prev, { id: botMsgId, role: 'assistant', text: '' }]);

    try {
      let fullReply = '';
      await streamPakLlmChat({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: q },
        ],
        incognito: false,
        onToken: (tok) => {
          fullReply += tok;
          setTestMessages((prev) =>
            prev.map((m) => (m.id === botMsgId ? { ...m, text: fullReply } : m))
          );
        },
      });
      if (!fullReply.trim()) {
        // Grounded local fallback if API returned empty
        const fallback = `As-salamu alaykum! Thank you for contacting **${bp.name}**. Our hours are ${bp.hours}. ${
          (agent.knowledgeBase || [])[0]?.content || 'Please let us know how we can assist you further!'
        }`;
        setTestMessages((prev) =>
          prev.map((m) => (m.id === botMsgId ? { ...m, text: fallback } : m))
        );
      }
    } catch {
      const fallback = `As-salamu alaykum! Thank you for messaging **${bp.name}**. Our hours are ${bp.hours}. A team member will be happy to assist you!`;
      setTestMessages((prev) =>
        prev.map((m) => (m.id === botMsgId ? { ...m, text: fallback } : m))
      );
    } finally {
      setTestBusy(false);
    }
  };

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
            <p className="feature-modal-sub">Pak-LLM AI Customer Agent, Catalog, Quick Replies (/), Labels &amp; Broadcasts</p>
          </div>
          <Link
            to="/checkout"
            className="biz-upgrade-chip"
            data-testid="biz-suite-checkout-link"
            onClick={onClose}
          >
            <CreditCard size={14} /> Plans &amp; Swich Billing
          </Link>
          <button type="button" className="feature-close-btn" aria-label="Close Business Suite" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="settings-tabs" role="tablist">
          {[
            ['aiAgent', 'AI Customer Agent', Bot],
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

          {/* TAB 0: PAK-LLM BUSINESS AI CUSTOMER SUPPORT AGENT */}
          {tab === 'aiAgent' && (
            <div className="ai-agent-grid" data-testid="biz-panel-ai-agent">
              <div className="superset-stack">
                <div className="superset-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Sparkles size={15} style={{ color: '#10b981' }} /> Pak-LLM Business AI Agent
                    </strong>
                    <span className="biz-plan-badge">Business Pro • Swich Ready</span>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--wa-text-sub)', margin: 0 }}>
                    Train your own 24/7 customer support assistant powered by <strong>Pak-LLM AI</strong>. It answers
                    customer questions using your business profile, catalog, and FAQ knowledge base.
                  </p>
                  <label className="superset-check">
                    <input
                      type="checkbox"
                      data-testid="ai-agent-enabled-toggle"
                      checked={Boolean(agent.enabled)}
                      onChange={(e) => updateAgent({ enabled: e.target.checked })}
                    />
                    <strong>Enable automated AI replies for customer inquiries</strong>
                  </label>
                  <label className="superset-check">
                    <input
                      type="checkbox"
                      checked={Boolean(agent.includeCatalog)}
                      onChange={(e) => updateAgent({ includeCatalog: e.target.checked })}
                    />
                    <span>Auto-sync Product Catalog ({state.catalog.length} items) into AI knowledge</span>
                  </label>
                </div>

                <div className="superset-card">
                  <strong>Agent Identity &amp; Training Guidelines</strong>
                  <input
                    aria-label="AI Agent Name"
                    data-testid="ai-agent-name-input"
                    className="modal-input"
                    placeholder="Agent Name (e.g. Noor Support Assistant)"
                    value={agent.agentName}
                    onChange={(e) => updateAgent({ agentName: e.target.value })}
                  />
                  <select
                    aria-label="AI Agent Tone"
                    className="modal-input"
                    value={agent.tone}
                    onChange={(e) => updateAgent({ tone: e.target.value })}
                  >
                    <option value="friendly">Friendly &amp; Helpful (Recommended)</option>
                    <option value="formal">Formal &amp; Corporate</option>
                    <option value="concise">Short &amp; Direct</option>
                    <option value="bilingual">Bilingual (English + Urdu)</option>
                  </select>
                  <textarea
                    aria-label="AI Agent Instructions"
                    data-testid="ai-agent-instructions-input"
                    className="modal-input"
                    rows={3}
                    placeholder="Tell Pak-LLM AI how to greet customers, answer questions, and when to hand off to a human..."
                    value={agent.instructions}
                    onChange={(e) => updateAgent({ instructions: e.target.value })}
                  />
                  <button
                    type="button"
                    className="modal-btn"
                    data-testid="ai-agent-save-btn"
                    onClick={() => setFeedback('Saved Pak-LLM Business AI Agent settings & training.')}
                  >
                    Save AI Agent Training
                  </button>
                </div>

                <form onSubmit={handleAddKb} className="superset-card">
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <BookOpen size={14} /> Train Knowledge Base (FAQs &amp; Policies)
                  </strong>
                  <input
                    aria-label="FAQ topic title"
                    data-testid="ai-kb-title-input"
                    className="modal-input"
                    placeholder="Topic (e.g. Delivery Time, Return Policy, Consultation Fee)"
                    value={newKb.title}
                    onChange={(e) => setNewKb((p) => ({ ...p, title: e.target.value }))}
                  />
                  <textarea
                    aria-label="FAQ training answer"
                    data-testid="ai-kb-content-input"
                    className="modal-input"
                    rows={2}
                    placeholder="Exact answer or policy your AI Agent should share with customers..."
                    value={newKb.content}
                    onChange={(e) => setNewKb((p) => ({ ...p, content: e.target.value }))}
                  />
                  <button type="submit" className="modal-btn" data-testid="ai-kb-add-btn">
                    <Plus size={14} /> Add Training Snippet
                  </button>
                </form>

                <div className="superset-list">
                  {(agent.knowledgeBase || []).map((k) => (
                    <div key={k.id} className="superset-item-card">
                      <div style={{ flex: 1 }}>
                        <strong>{k.title}</strong>
                        <p>{k.content}</p>
                      </div>
                      <button
                        type="button"
                        className="btn-danger-sm"
                        aria-label={`Remove ${k.title}`}
                        onClick={() =>
                          updateAgent({
                            knowledgeBase: (agent.knowledgeBase || []).filter((x) => x.id !== k.id),
                          })
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* LIVE TEST SANDBOX */}
              <div className="ai-agent-sandbox" data-testid="ai-agent-sandbox">
                <div className="ai-sandbox-header">
                  <div>
                    <strong>Test Your AI Agent Live</strong>
                    <span>Simulates a real customer chat powered by Pak-LLM AI</span>
                  </div>
                  <button
                    type="button"
                    className="starred-action-btn"
                    onClick={() => setTestMessages([])}
                  >
                    Clear
                  </button>
                </div>

                <div className="ai-sandbox-prompts">
                  {[
                    'What are your working hours?',
                    'What services and prices are in your catalog?',
                    'How can I pay for an order?',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      className="ai-sample-chip"
                      onClick={() => handleTestAgent(sample)}
                    >
                      {sample}
                    </button>
                  ))}
                </div>

                <div className="ai-sandbox-messages" data-testid="ai-sandbox-messages">
                  <div className="ai-sandbox-msg assistant">
                    <strong>{agent.agentName}</strong>
                    <p>{agent.welcomeMessage}</p>
                  </div>
                  {testMessages.map((m) => (
                    <div key={m.id} className={`ai-sandbox-msg ${m.role}`}>
                      <strong>{m.role === 'user' ? 'Test Customer' : agent.agentName}</strong>
                      <p>{m.text || (testBusy ? 'Thinking with Pak-LLM AI…' : '')}</p>
                    </div>
                  ))}
                </div>

                <form
                  className="ai-sandbox-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleTestAgent();
                  }}
                >
                  <input
                    aria-label="Test customer message"
                    data-testid="ai-sandbox-input"
                    className="modal-input"
                    placeholder="Ask a test customer question..."
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="modal-btn"
                    data-testid="ai-sandbox-send-btn"
                    disabled={testBusy}
                    style={{ width: 'auto', padding: '0 14px' }}
                  >
                    <Send size={14} /> {testBusy ? 'Testing…' : 'Test'}
                  </button>
                </form>

                <div className="ai-sandbox-billing-note">
                  <span>Business Suite + Pak-LLM AI Agent starts at <strong>PKR 1,499/mo</strong> via Swich.</span>
                  <Link to="/checkout" onClick={onClose}>View Plans &amp; Checkout →</Link>
                </div>
              </div>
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

              <div className="superset-card" data-testid="org-verification-card">
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <ShieldCheck size={15} style={{ color: '#059669' }} /> Masjid / NGO Organization Verification
                </strong>
                <p style={{ fontSize: '0.8rem', color: 'var(--wa-text-sub)', margin: 0 }}>
                  Approving official Masjid or NGO verification requires AAL3 SBF Passkey confirmation.
                </p>
                <button
                  type="button"
                  className="modal-btn"
                  data-testid="org-verify-stepup-btn"
                  onClick={() => setShowOrgVerifyStepUp(true)}
                >
                  <ShieldCheck size={14} /> Approve Organization Verification (SBF Passkey)
                </button>
              </div>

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

      <PasskeyStepUpModal
        open={showOrgVerifyStepUp}
        feature="organization-verification"
        purpose="admin_action"
        actionLabel="Approve Masjid / NGO Verification"
        onClose={() => setShowOrgVerifyStepUp(false)}
        onVerified={(res) => {
          setShowOrgVerifyStepUp(false);
          setFeedback(`Organization verification approved via ${res?.provider || 'SBF Passkey'} (AAL3).`);
        }}
      />
    </div>
  );
}
