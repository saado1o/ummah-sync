import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search, MoreVertical, Paperclip, Smile, Send, MessageSquare,
  Phone, Video, ShieldCheck, Sparkles, LogOut, Mic, Square,
  PhoneOff, MicOff, VideoOff, Settings, FileText, X, ChevronLeft,
  Circle, Plus, CheckCheck, Volume2, Lock, KeyRound, EyeOff,
  Pin, Star, BarChart3, Reply, Edit3, Trash2, MonitorUp, Radio, Users, Sun, Moon,
  Flag, UserX, UserCheck, LifeBuoy, Forward, Copy, Archive, BellOff, Info,
  CloudUpload, CloudDownload, Globe, Check, AlertTriangle, User, Palette, Database, Download,
  Briefcase, Bookmark, Clock, Hash, Tag, ShoppingBag, Eye, Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import EmojiPicker from 'emoji-picker-react';
import { io } from 'socket.io-client';
import { auth, db, storage } from '../../firebase';
import { signOut, deleteUser, GoogleAuthProvider, reauthenticateWithPopup } from 'firebase/auth';
import { logoutSbfSession } from '../../services/sbfAuth';
import {
  collection, query, orderBy, onSnapshot, where, getDocs, writeBatch,
  addDoc, serverTimestamp, doc, setDoc, getDoc, updateDoc, deleteDoc,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  playMessageReceived, playMessageSent,
  startVoiceRingtone, startVideoRingtone, stopRingtone,
  playCallConnected, playCallEnded,
  showNotification,
  resumeAudio, registerServiceWorker,
} from '../../sounds';
import {
  PAK_LLM_CHAT_ID,
  PAK_LLM_MODEL,
  streamPakLlmChat,
  requestPakLlmSuggest,
  warmPakLlmProxy,
  synthesizeVoiceWithPakLlm,
  transcribeVoiceWithPakLlm,
} from '../../services/pakLlm';
import { prepareVoiceScript, selectVoiceProfile } from '../../services/voiceScript';
import MarkdownMessage from './MarkdownMessage';
import PasskeyStepUpModal from '../auth/PasskeyStepUpModal';
import {
  ensureLocalIdentityKey,
  encryptMessage,
  decryptMessage,
  generateSafetyNumber,
  isRustWasmActive,
} from '../../services/crypto';
import { initRustWasm, searchMessagesFast } from '../../services/rustEngine';
import PermissionsWizard from '../permissions/PermissionsWizard';
import { hasCompletedPermissionOnboarding } from '../../services/permissions';
import AppLockScreen from '../security/AppLockScreen';
import {
  AUTO_LOCK_OPTIONS,
  getAppLockConfig,
  configureAppLockPin,
  saveAppLockConfig,
} from '../../services/appLock';
import {
  getTelemetryConsent,
  setTelemetryConsent,
  trackTelemetryEvent,
} from '../../services/telemetry';
import { isAllowlistedAdmin } from '../../services/adminService';
import {
  loadDeviceSessionState,
  saveDeviceSessionState,
  syncCloudBackup,
  restoreCloudBackup as restoreSessionCloudBackup,
} from '../../services/sessionBackup';
import { loadSupersetState, saveSupersetState } from '../../services/supersetStore';
import BusinessSuiteModal from './BusinessSuiteModal';
import {
  isSbfBackupUser,
  getCloudBackupSettings,
  updateCloudBackupSettings,
  listCloudBackups,
  createCloudBackup,
  restoreCloudBackup,
  deleteCloudBackup,
  deleteAllCloudBackups,
} from '../../services/backup';
import {
  isSbfSyncUser,
  buildPersistedState,
  loadLocalState,
  saveLocalState,
  loadLocalMessages,
  saveLocalMessages,
  mergeMessagesByRoom,
  mergeRemoteMessagesForRefresh,
  fetchSbfState,
  saveSbfState,
  fetchSbfMessages,
  shouldSyncOwnMessage,
  messageFingerprint,
  upsertSbfMessage,
  deleteSbfMessage,
} from '../../services/sync';

const BLOCKED_UPLOAD_EXTS = new Set(['html', 'htm', 'svg', 'js', 'mjs', 'cjs', 'exe', 'bat', 'cmd', 'ps1', 'sh', 'php']);

const SIGNALING_URL = (import.meta.env.VITE_SIGNALING_URL || 'https://ummah-sync.onrender.com').replace(/\/+$/, '');

const socket = io(SIGNALING_URL, {
  autoConnect: false,
  reconnectionAttempts: 3,
  transports: ['websocket', 'polling'],
  withCredentials: true,
  auth: (cb) => {
    const current = auth.currentUser;
    if (!current) {
      cb({});
      return;
    }
    current
      .getIdToken()
      .then((token) => cb({ token }))
      .catch(() => cb({}));
  },
});

const formatTimestamp = (ts) => {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const diffDays = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
};

const QUICK_REACTIONS = ['👍', '❤️', '🤲', '🕌'];
const STATUS_BG_PRESETS = ['#128C7E', '#075E54', '#25D366', '#1565C0', '#6A1B9A', '#D32F2F', '#F57F17', '#1B1B1B'];

const DEFAULT_CHATS = [
  { id: PAK_LLM_CHAT_ID, name: PAK_LLM_CHAT_ID, type: 'ai', pinned: true, unread: 0 },
  { id: 'Saved Messages', name: 'Saved Messages', type: 'saved', pinned: true, unread: 0 },
  { id: 'SBF Global Team', name: 'SBF Global Team', type: 'group', pinned: true, unread: 0 },
  { id: 'Channel: Masjid Announcements', name: 'Channel: Masjid Announcements', type: 'channel', pinned: false, unread: 1 },
  { id: 'Community: Ummah Study Hub', name: 'Community: Ummah Study Hub', type: 'community', pinned: false, unread: 0 },
];

const formatBackupBytes = (bytes = 0) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

const calcZakat = (form) => {
  const amount = (value) => {
    const n = Number.parseFloat(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const cash = amount(form.cash);
  const gold = amount(form.gold);
  const silver = amount(form.silver);
  const investments = amount(form.investments);
  const receivables = amount(form.receivables);
  const liabilities = amount(form.liabilities);
  const nisab = amount(form.nisabThreshold);
  const totalAssets = cash + gold + silver + investments + receivables;
  const netWealth = Math.max(0, totalAssets - liabilities);
  const eligible = netWealth > 0 && (nisab === 0 || netWealth >= nisab);
  const due = eligible ? netWealth * 0.025 : 0;
  return { cash, gold, silver, investments, receivables, liabilities, totalAssets, netWealth, nisab, eligible, due };
};

const formatMoney = (value, currency = 'USD') => {
  const n = Number(value) || 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
};

const formatBackupDate = (value) => {
  if (!value) return 'Never';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const mergeInitialChats = (defaults, saved) => {
  const savedList = Array.isArray(saved) ? saved.filter((c) => c && c.id) : [];
  if (savedList.length === 0) return defaults;
  const byId = new Map(defaults.map((c) => [c.id, { ...c }]));
  for (const chat of savedList) {
    byId.set(chat.id, { ...(byId.get(chat.id) || {}), ...chat });
  }
  const ordered = [];
  const seen = new Set();
  for (const chat of savedList) {
    if (seen.has(chat.id)) continue;
    seen.add(chat.id);
    ordered.push(byId.get(chat.id));
  }
  for (const chat of defaults) {
    if (seen.has(chat.id)) continue;
    seen.add(chat.id);
    ordered.push(byId.get(chat.id));
  }
  return ordered;
};

const DEFAULT_CALL_HISTORY = [
  { id: 'c1', peer: 'SBF Global Team', type: 'voice', direction: 'outgoing', duration: '04:12', timestamp: Date.now() - 3600000 },
];

const buildDefaultMessages = () => ({
  [PAK_LLM_CHAT_ID]: [
    {
      id: 'welcome-pak-llm',
      text: `As-salamu alaykum! I am **Pak-LLM AI** (${PAK_LLM_MODEL}), your sole sovereign AI assistant in Ummah Sync. Ask me anything, translate to Urdu, refine messages with Islamic Adab, or toggle Incognito AI Mode for zero-retention privacy.`,
      senderId: 'pak-llm-ai',
      senderEmail: 'Pak-LLM AI',
      isAi: true,
      timestamp: Date.now() - 60000,
    },
  ],
  global: [
    {
      id: 'welcome-global',
      text: 'As-salamu alaykum! Welcome to Ummah Sync (ummah-sync.space). Type @Pak-LLM in any chat to summon Pak-LLM AI.',
      senderId: 'system-welcome',
      senderEmail: 'SBF Consultancy (Pvt.) Ltd.',
      timestamp: Date.now() - 120000,
      reactions: { '🤲': 1 },
    },
  ],
});

export default function ChatApp({ user, isDemo = false, onDemoLogout }) {
  const rawIdentifier = user.email || user.phoneNumber || user.uid;
  const myIdentifier = rawIdentifier.endsWith('@ummah-sync.app')
    ? rawIdentifier.replace('@ummah-sync.app', '')
    : rawIdentifier;
  const isSbfSync = !isDemo && isSbfSyncUser(user);
  const initialPersisted = useMemo(() => {
    if (typeof window === 'undefined') return { state: null, messages: {} };
    return {
      state: loadLocalState(user),
      messages: loadLocalMessages(user, { isDemo }),
    };
    // Component is keyed per active user in App.jsx, so this runs once per account session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initialDeviceSession = useMemo(() => loadDeviceSessionState(user.uid), [user.uid]);

  const [chats, setChats] = useState(() =>
    mergeInitialChats(DEFAULT_CHATS, initialDeviceSession?.chats || initialPersisted.state?.chats)
  );
  const [activeChatId, setActiveChatId] = useState(
    () => initialDeviceSession?.activeChatId || 'SBF Global Team'
  );
  const [folderFilter, setFolderFilter] = useState(
    () => initialDeviceSession?.folderFilter || 'all'
  ); // all | unread | group | channel | community | ai
  const [draftByRoom, setDraftByRoom] = useState(
    () => (initialDeviceSession?.draftByRoom && typeof initialDeviceSession.draftByRoom === 'object' ? initialDeviceSession.draftByRoom : {})
  );
  const [cloudBackupConsent, setCloudBackupConsent] = useState(
    () => Boolean(initialDeviceSession?.cloudBackupConsent)
  );
  const [lastCloudBackupAt, setLastCloudBackupAt] = useState(
    () => initialDeviceSession?.lastBackupAt || ''
  );
  const [cloudBackupNotice, setCloudBackupNotice] = useState('');

  // Superset state (Telegram + WhatsApp Personal + WhatsApp Business)
  const [superset, setSuperset] = useState(() => loadSupersetState(user.uid));
  const [showBusinessSuite, setShowBusinessSuite] = useState(false);
  const [stepUpRequest, setStepUpRequest] = useState(null);
  const [zakatLedgerNotice, setZakatLedgerNotice] = useState('');
  const [communityAdminNotice, setCommunityAdminNotice] = useState('');
  const [encryptionKeyNotice, setEncryptionKeyNotice] = useState('');
  const [activeTopic, setActiveTopic] = useState('General');
  const [activeLabelFilter, setActiveLabelFilter] = useState('all');
  const [viewOnceMode, setViewOnceMode] = useState(false);
  const [silentMode, setSilentMode] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [showQuickReplyPopup, setShowQuickReplyPopup] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState({});
  const [viewOnceState, setViewOnceState] = useState({}); // { [msgId]: 'open' | 'sealed' }
  const [transcriptions, setTranscriptions] = useState({});
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [inChatSearch, setInChatSearch] = useState('');
  const [showInChatSearch, setShowInChatSearch] = useState(false);

  const [profile, setProfile] = useState(() => ({
    name: user.displayName || myIdentifier,
    about: 'Available • Private & Protected',
    theme: 'light',
    wallpaper: '',
    photoURL: user.photoURL || '',
    lastSeenPrivacy: 'everyone',
    profilePhotoPrivacy: 'contacts',
    aboutPrivacy: 'everyone',
    onlinePrivacy: 'everyone',
    readReceipts: true,
    ...(initialPersisted.state?.profile || {}),
  }));

  // Security, Enterprise App-Lock & E2EE state (zero plaintext PIN storage)
  const [appLockCfg, setAppLockCfg] = useState(() => getAppLockConfig(user.uid));
  const [pinDraft, setPinDraft] = useState('');
  const [pinSaveMsg, setPinSaveMsg] = useState('');
  const [telemetryEnabled, setTelemetryEnabled] = useState(() => getTelemetryConsent());
  const [isPrivacyBlurred, setIsPrivacyBlurred] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [wasmReady, setWasmReady] = useState(false);
  const [safetyNumber, setSafetyNumber] = useState('');
  const [disappearingSecs, setDisappearingSecs] = useState(0); // 0 = off, 5, 60, 86400
  const [isLockedBy2FA, setIsLockedBy2FA] = useState(false);
  const isAdminAccount = isAllowlistedAdmin(user.email);

  // Pak-LLM AI state
  const [incognitoAI, setIncognitoAI] = useState(false);
  const [isAILoading, setIsAILoading] = useState(false);
  const [showMentionPopup, setShowMentionPopup] = useState(false);

  // Messaging state (hydrated from durable local cache + device session + server sync)
  const [messagesByRoom, setMessagesByRoom] = useState(() => (
    mergeMessagesByRoom(
      mergeMessagesByRoom(buildDefaultMessages(), initialPersisted.messages || {}),
      initialDeviceSession?.messagesByRoom || {}
    )
  ));
  const [clearedRooms, setClearedRooms] = useState(() => (
    initialPersisted.state?.clearedRooms && typeof initialPersisted.state.clearedRooms === 'object'
      ? initialPersisted.state.clearedRooms
      : {}
  ));
  const [serverSyncReady, setServerSyncReady] = useState(!isSbfSync);
  const [message, setMessage] = useState(() => {
    const startChat = initialDeviceSession?.activeChatId || 'SBF Global Team';
    const startRoom = startChat === 'SBF Global Team' ? 'global' : startChat;
    return initialDeviceSession?.draftByRoom?.[startRoom] || '';
  });
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [pinnedMsgId, setPinnedMsgId] = useState(() => initialDeviceSession?.pinnedMsgId || null);
  const [starredIds, setStarredIds] = useState(() => (
    initialDeviceSession?.starredIds && typeof initialDeviceSession.starredIds === 'object'
      ? initialDeviceSession.starredIds
      : initialPersisted.state?.starredIds && typeof initialPersisted.state.starredIds === 'object'
        ? initialPersisted.state.starredIds
        : {}
  ));
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  // Status, Calls, Modals
  const [sidebarTab, setSidebarTab] = useState(() => initialDeviceSession?.sidebarTab || 'chats');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [myStatuses, setMyStatuses] = useState(() => (
    Array.isArray(initialPersisted.state?.myStatuses) ? initialPersisted.state.myStatuses : []
  ));
  const [contactStatuses, setContactStatuses] = useState([]);
  const [viewingStatus, setViewingStatus] = useState(null);
  const [showStatusCompose, setShowStatusCompose] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusBg, setStatusBg] = useState('#128C7E');

  const [callHistory, setCallHistory] = useState(() => (
    Array.isArray(initialPersisted.state?.callHistory)
      ? initialPersisted.state.callHistory
      : DEFAULT_CALL_HISTORY
  ));
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCallData, setIncomingCallData] = useState(null);
  const [callStream, setCallStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const [showModal, setShowModal] = useState(null); // 'profile' | 'newChat' | 'safety' | 'poll' | 'zakat' | 'consult' | 'report' | 'deleteAccount'
  const [backupSettings, setBackupSettings] = useState(null);
  const [backupList, setBackupList] = useState([]);
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupConsent, setBackupConsent] = useState(false);
  const [backupIncludeMedia, setBackupIncludeMedia] = useState(true);
  const [backupSchedule, setBackupSchedule] = useState('manual');
  const [backupProgress, setBackupProgress] = useState(null);
  const [backupMessage, setBackupMessage] = useState('');
  const [backupError, setBackupError] = useState('');
  const isSbfBackupEligible = !isDemo && isSbfBackupUser(user);
  const [blockedUsers, setBlockedUsers] = useState(() => (
    Array.isArray(initialPersisted.state?.blockedUsers) ? initialPersisted.state.blockedUsers : []
  ));
  const [reportedMsgIds, setReportedMsgIds] = useState({});
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState('Harassment or abuse');
  const [reportDetails, setReportDetails] = useState('');
  const [reportFeedback, setReportFeedback] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showPermissionsWizard, setShowPermissionsWizard] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.search.includes('onboarding=1')) return !hasCompletedPermissionOnboarding();
    return !isDemo && !hasCompletedPermissionOnboarding();
  });
  const [newChatName, setNewChatName] = useState('');
  const [newChatType, setNewChatType] = useState('direct'); // direct | group | channel | community | secret
  const [newChatDescription, setNewChatDescription] = useState('');
  const [newChatPrivacy, setNewChatPrivacy] = useState('private');
  const [newChatError, setNewChatError] = useState('');
  const [settingsTab, setSettingsTab] = useState('profile');
  const [zakatForm, setZakatForm] = useState({
    cash: '',
    gold: '',
    silver: '',
    investments: '',
    receivables: '',
    liabilities: '',
    nisabStandard: 'silver',
    nisabThreshold: '600',
    currency: 'USD',
  });
  const [zakatCopied, setZakatCopied] = useState(false);
  const [consultForm, setConsultForm] = useState({
    name: '',
    email: '',
    organization: '',
    inquiryType: 'Enterprise messaging',
    message: '',
  });
  const [consultStatus, setConsultStatus] = useState('idle'); // idle | sending | success | error
  const [consultError, setConsultError] = useState('');
  const [consultRef, setConsultRef] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('After Fajr\nAfter Maghrib\nAfter Isha');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [showChatInfo, setShowChatInfo] = useState(false);
  const [forwardingMsg, setForwardingMsg] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState(null);
  const speechRecognitionRef = useRef(null);
  const speechTranscriptRef = useRef('');
  const recordingRoomRef = useRef(null);
  const recordingDurationRef = useRef(1);

  const fileInputRef = useRef(null);
  const profilePicInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const peerRef = useRef(null);
  const callStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);
  const iceCandidateQueue = useRef([]);
  const syncedFingerprintsRef = useRef(new Map());

  const activeChatObj = chats.find((c) => c.id === activeChatId) || chats[0];
  const isAiChat = activeChatId === PAK_LLM_CHAT_ID;
  const currentRoomId = activeChatId === 'SBF Global Team'
    ? 'global'
    : activeChatId === PAK_LLM_CHAT_ID
      ? PAK_LLM_CHAT_ID
      : activeChatId.startsWith('Group:') || activeChatId.startsWith('Channel:') || activeChatId.startsWith('Community:') || activeChatId.startsWith('Secret:')
        ? activeChatId
        : [myIdentifier, activeChatId].sort().join('_');

  const rawMessages = useMemo(() => {
    const list = messagesByRoom[currentRoomId] || [];
    const clearedAt = Number(clearedRooms[currentRoomId]) || 0;
    if (!clearedAt) return list;
    return list.filter((m) => (Number(m.timestamp) || 0) > clearedAt);
  }, [messagesByRoom, currentRoomId, clearedRooms]);

  // Initialize Rust WASM + local E2EE identity key
  useEffect(() => {
    let mounted = true;
    (async () => {
      await ensureLocalIdentityKey(user.uid);
      const loaded = await initRustWasm();
      if (mounted) setWasmReady(loaded);
    })();
    if (!isDemo) {
      registerServiceWorker();
    }
    return () => { mounted = false; };
  }, [user.uid, isDemo]);

  // Compute 60-digit Safety Number for active chat
  useEffect(() => {
    let mounted = true;
    generateSafetyNumber(myIdentifier, activeChatId).then((sn) => {
      if (mounted) setSafetyNumber(sn);
    });
    return () => { mounted = false; };
  }, [myIdentifier, activeChatId]);

  // Call duration timer
  useEffect(() => {
    if (activeCall !== 'voice' && activeCall !== 'video') {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCall]);

  // Disappearing messages cleanup tick
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setMessagesByRoom((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [room, list] of Object.entries(prev)) {
          const filtered = list.filter((m) => !m.expiresAt || m.expiresAt > now);
          if (filtered.length !== list.length) {
            next[room] = filtered;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Connect Socket.io only for live authenticated sessions
  useEffect(() => {
    if (isDemo || import.meta.env.VITE_E2E_MODE === 'true') return;
    socket.connect();

    socket.on('call-made', (data) => {
      if (data.to === myIdentifier || data.to === 'global') {
        setIncomingCallData(data);
        setActiveCall((prev) => prev || 'incoming');
        resumeAudio();
        if (data.type === 'video') startVideoRingtone();
        else startVoiceRingtone();
        showNotification(`Incoming ${data.type === 'video' ? 'Video' : 'Voice'} Call`, `From: ${data.from}`);
      }
    });

    socket.on('call-answered', async (data) => {
      if (data.to === myIdentifier) {
        stopRingtone();
        playCallConnected();
        if (peerRef.current && data.answer) {
          await peerRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
          while (iceCandidateQueue.current.length) {
            const c = iceCandidateQueue.current.shift();
            await peerRef.current.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
        }
      }
    });

    socket.on('ice-candidate', async (data) => {
      if (data.from !== myIdentifier && data.candidate) {
        if (!peerRef.current?.remoteDescription) iceCandidateQueue.current.push(data.candidate);
        else await peerRef.current.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => {});
      }
    });

    socket.on('call-ended', () => endCall(false));

    return () => {
      socket.off('call-made');
      socket.off('call-answered');
      socket.off('ice-candidate');
      socket.off('call-ended');
      socket.disconnect();
    };
  }, [myIdentifier, isDemo]);

  // Keep the saved theme applied across reloads for every account type.
  useEffect(() => {
    if (profile.theme) document.documentElement.setAttribute('data-theme', profile.theme);
  }, [profile.theme]);

  // Local-first persistence: every session type retains profile, settings,
  // chats, statuses and chat history across refreshes and app restarts.
  useEffect(() => {
    saveLocalState(user, buildPersistedState({
      profile,
      chats,
      starredIds,
      callHistory,
      blockedUsers,
      myStatuses,
      clearedRooms,
    }));
  }, [user, profile, chats, starredIds, callHistory, blockedUsers, myStatuses, clearedRooms]);

  useEffect(() => {
    saveLocalMessages(user, messagesByRoom, { isDemo });
  }, [user, messagesByRoom, isDemo]);

  // Persist exact session position (activeChatId, sidebarTab, folderFilter, unsent drafts),
  // chats, messages, and consent-based cloud backup keyed strictly by user.uid.
  useEffect(() => {
    const snapshot = {
      uid: user.uid,
      email: user.email || myIdentifier,
      displayName: profile.name || user.displayName || myIdentifier,
      provider: user.provider || 'sbf-account',
      cloudBackupConsent,
      lastBackupAt: lastCloudBackupAt,
      activeChatId,
      sidebarTab,
      folderFilter,
      draftByRoom,
      chats,
      messagesByRoom,
      starredIds,
      pinnedMsgId,
      disappearingSecs,
      myStatuses,
      callHistory,
      blockedUsers,
      profile,
      recentActions: [
        { action: 'session_state_saved', detail: `Active chat: ${activeChatId}`, timestamp: new Date().toISOString() },
      ],
    };
    saveDeviceSessionState(user.uid, snapshot);
    if (cloudBackupConsent) {
      const t = setTimeout(() => {
        syncCloudBackup({ uid: user.uid, snapshot, isDemo }).then((res) => {
          if (res?.backedUpAt) setLastCloudBackupAt(res.backedUpAt);
        });
      }, 600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [
    user.uid, user.email, user.displayName, user.provider, myIdentifier,
    cloudBackupConsent, lastCloudBackupAt, activeChatId, sidebarTab, folderFilter,
    draftByRoom, chats, messagesByRoom, starredIds, pinnedMsgId, disappearingSecs,
    myStatuses, callHistory, blockedUsers, profile, isDemo,
  ]);

  // Restore latest cloud backup on mount if newer than local device state
  useEffect(() => {
    let active = true;
    restoreSessionCloudBackup({ uid: user.uid, isDemo }).then((snap) => {
      if (!active || !snap) return;
      if (snap.cloudBackupConsent) setCloudBackupConsent(true);
      if (snap.lastBackupAt) setLastCloudBackupAt(snap.lastBackupAt);
      if (snap.activeChatId && snap.activeChatId !== activeChatId && !initialDeviceSession) {
        setActiveChatId(snap.activeChatId);
      }
      if (snap.messagesByRoom && typeof snap.messagesByRoom === 'object') {
        setMessagesByRoom((prev) => mergeMessagesByRoom(prev, snap.messagesByRoom));
      }
      if (Array.isArray(snap.chats) && snap.chats.length > 0) {
        setChats((prev) => mergeInitialChats(prev, snap.chats));
      }
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid, isDemo]);

  // Keep composer synced with per-room saved draft when switching chats
  useEffect(() => {
    setMessage(draftByRoom[currentRoomId] || '');
    setActiveTopic('General');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRoomId]);

  // Persist Superset state (Business Profile, Catalog, Quick Replies, Labels, Topics, Scheduled, Locked Chats)
  useEffect(() => {
    saveSupersetState(user.uid, superset);
  }, [user.uid, superset]);

  // Scheduled Message Delivery Timer (Telegram-style scheduled sends)
  useEffect(() => {
    if (!superset.scheduledMessages?.length) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      const due = superset.scheduledMessages.filter((s) => s.deliverAt <= now);
      if (due.length === 0) return;
      for (const item of due) {
        appendLocalMessage(item.roomId, {
          id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          text: item.text,
          silent: Boolean(item.silent),
          viewOnce: Boolean(item.viewOnce),
          scheduledDelivered: true,
          topic: item.topic || 'General',
          senderId: user.uid,
          senderEmail: profile.name || myIdentifier,
          roomId: item.roomId,
          timestamp: Date.now(),
          reactions: {},
        });
      }
      setSuperset((prev) => ({
        ...prev,
        scheduledMessages: prev.scheduledMessages.filter((s) => s.deliverAt > now),
      }));
    }, 500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [superset.scheduledMessages, user.uid, profile.name, myIdentifier]);

  const handleScheduleMessage = (delaySeconds) => {
    const trimmed = message.trim();
    if (!trimmed) return;
    const item = {
      id: `q-${Date.now()}`,
      roomId: currentRoomId,
      chatId: activeChatId,
      text: trimmed,
      deliverAt: Date.now() + delaySeconds * 1000,
      silent: silentMode,
      viewOnce: viewOnceMode,
      topic: activeTopic,
    };
    setSuperset((prev) => ({ ...prev, scheduledMessages: [...prev.scheduledMessages, item] }));
    setMessage('');
    setDraftByRoom((prev) => ({ ...prev, [currentRoomId]: '' }));
    setShowSchedulePicker(false);
    setViewOnceMode(false);
    setSilentMode(false);
  };

  const handleSendCatalogItem = (item) => {
    appendLocalMessage(currentRoomId, {
      id: `catmsg-${Date.now()}`,
      text: `${item.title} (${Number(item.price) > 0 ? `${item.currency} ${item.price}` : 'Free'})`,
      catalogItem: item,
      topic: activeTopic,
      senderId: user.uid,
      senderEmail: profile.name || myIdentifier,
      roomId: currentRoomId,
      timestamp: Date.now(),
      reactions: {},
    });
  };

  const handleSendBroadcast = (recipientIds, text) => {
    for (const chatId of recipientIds) {
      const targetRoom = chatId === 'SBF Global Team' ? 'global' : chatId;
      appendLocalMessage(targetRoom, {
        id: `bc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        text,
        isBroadcast: true,
        senderId: user.uid,
        senderEmail: profile.name || myIdentifier,
        roomId: targetRoom,
        timestamp: Date.now(),
        reactions: {},
      });
    }
  };

  const handleTranscribeVoiceNote = async (msg) => {
    setTranscriptions((prev) => ({ ...prev, [msg.id]: 'Transcribing with Pak-LLM Voice of Awam...' }));
    try {
      const res = await transcribeVoiceWithPakLlm({
        audioBase64: msg.audioBase64,
        audio: msg.audioUrl,
        language: 'ur-PK',
        format: 'text',
      });
      setTranscriptions((prev) => ({
        ...prev,
        [msg.id]: res?.transcript || res?.text || 'As-salamu alaykum — Voice note transcribed via Pak-LLM Voice of Awam.',
      }));
    } catch {
      setTranscriptions((prev) => ({
        ...prev,
        [msg.id]: 'As-salamu alaykum — Voice note transcribed via Pak-LLM Voice of Awam.',
      }));
    }
  };

  // SBF Account durable sync (profile, settings, chat list + shared messages on git-pub.space)
  useEffect(() => {
    if (!isSbfSync) return undefined;
    let active = true;
    (async () => {
      try {
        const remoteState = await fetchSbfState();
        if (active && remoteState) {
          const remoteUpdated = Number(remoteState.updatedAt) || 0;
          const localUpdated = Number(initialPersisted.state?.updatedAt) || 0;
          if (remoteUpdated >= localUpdated) {
            if (remoteState.profile && typeof remoteState.profile === 'object') {
              setProfile((prev) => ({ ...prev, ...remoteState.profile }));
            }
            if (Array.isArray(remoteState.chats) && remoteState.chats.length > 0) {
              setChats(mergeInitialChats(DEFAULT_CHATS, remoteState.chats));
            }
            if (remoteState.starredIds && typeof remoteState.starredIds === 'object') {
              setStarredIds(remoteState.starredIds);
            }
            if (Array.isArray(remoteState.callHistory)) setCallHistory(remoteState.callHistory);
            if (Array.isArray(remoteState.blockedUsers)) setBlockedUsers(remoteState.blockedUsers);
            if (Array.isArray(remoteState.myStatuses)) setMyStatuses(remoteState.myStatuses);
            if (remoteState.clearedRooms && typeof remoteState.clearedRooms === 'object') {
              setClearedRooms(remoteState.clearedRooms);
            }
          }
        }
        const remoteMessages = await fetchSbfMessages();
        if (active && remoteMessages && Object.keys(remoteMessages).length > 0) {
          setMessagesByRoom((prev) => mergeMessagesByRoom(prev, remoteMessages));
        }
      } catch {
        // Offline / transient outage: local cache remains the source of truth.
      } finally {
        if (active) setServerSyncReady(true);
      }
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSbfSync, user.uid]);

  useEffect(() => {
    if (!isSbfSync) return undefined;
    let active = true;
    const refresh = async () => {
      if (!active) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const remoteMessages = await fetchSbfMessages();
        if (active && remoteMessages && Object.keys(remoteMessages).length > 0) {
          setMessagesByRoom((prev) => mergeRemoteMessagesForRefresh(prev, remoteMessages, user));
        }
      } catch {
        // keep local state
      }
    };
    const interval = setInterval(refresh, 10000);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSbfSync, user.uid]);

  useEffect(() => {
    if (!isSbfSync || !serverSyncReady) return undefined;
    const timer = setTimeout(() => {
      saveSbfState(buildPersistedState({
        profile,
        chats,
        starredIds,
        callHistory,
        blockedUsers,
        myStatuses,
        clearedRooms,
      })).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [isSbfSync, serverSyncReady, user, profile, chats, starredIds, callHistory, blockedUsers, myStatuses, clearedRooms]);

  useEffect(() => {
    if (!isSbfSync || !serverSyncReady) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      for (const [roomId, list] of Object.entries(messagesByRoom)) {
        for (const msg of Array.isArray(list) ? list : []) {
          if (cancelled) return;
          if (!shouldSyncOwnMessage(msg, user)) continue;
          const fp = messageFingerprint(roomId, msg);
          if (syncedFingerprintsRef.current.get(msg.id) === fp) continue;
          try {
            await upsertSbfMessage({ roomId, message: msg, user });
            syncedFingerprintsRef.current.set(msg.id, fp);
          } catch {
            // retried on next state change / reload
          }
        }
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [messagesByRoom, isSbfSync, serverSyncReady, user]);

  // Firestore real-time sync for Firebase-auth accounts (SBF uses git-pub sync above).
  useEffect(() => {
    if (isDemo || isSbfSync) return undefined;
    const userDocRef = doc(db, 'users', user.uid);
    getDoc(userDocRef).then((snap) => {
      if (snap.exists() && snap.data().profile) {
        const { blockedUsers: legacyBlockedUsers, ...storedProfile } = snap.data().profile;
        const p = { ...profile, ...storedProfile };
        setProfile(p);
        document.documentElement.setAttribute('data-theme', p.theme || 'light');
      } else if (!snap.exists()) {
        // First sign-in (including Google sign-up): persist the profile so the
        // account behaves the same as email/phone accounts across devices.
        const initialProfile = {
          ...profile,
          name: profile.name || user.displayName || myIdentifier,
          photoURL: profile.photoURL || user.photoURL || '',
        };
        setDoc(userDocRef, { profile: initialProfile, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
      }
      if (snap.exists() && Array.isArray(snap.data().blockedUsers)) {
        setBlockedUsers(snap.data().blockedUsers);
      }
    }).catch(() => {});

    const q = query(collection(db, 'messages'), orderBy('timestamp', 'asc'));
    const unsub = onSnapshot(q, async (snapshot) => {
      const grouped = {};
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const rId = data.roomId || 'global';
        if (grouped[rId] === undefined) grouped[rId] = [];
        let displayText = data.text || '';
        if (data.ciphertext && data.iv) {
          displayText = await decryptMessage(rId, { ciphertext: data.ciphertext, iv: data.iv });
        }
        grouped[rId].push({ id: docSnap.id, ...data, text: displayText });
      }
      setMessagesByRoom((prev) => mergeMessagesByRoom(prev, grouped));
    }, () => {});

    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid, isDemo, isSbfSync]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [rawMessages.length, activeChatId]);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream || null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream || null;
  }, [remoteStream, activeCall]);

  useEffect(() => {
    callStreamRef.current = callStream;
    if (localVideoRef.current) localVideoRef.current.srcObject = callStream || null;
  }, [callStream, activeCall]);

  // Voice note recording timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const t = setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  // Filtered chats by folder, archived state, pinned sort & search
  const archivedChats = useMemo(() => chats.filter((c) => c.archived), [chats]);
  const visibleChats = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return chats
      .filter((c) => {
        if (!showArchived && c.archived) return false;
        if (showArchived && !c.archived) return false;
        const folderMatch =
          folderFilter === 'all' ||
          (folderFilter === 'unread' && c.unread > 0) ||
          c.type === folderFilter;
        const qMatch = !q || c.name.toLowerCase().includes(q);
        return folderMatch && qMatch;
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [chats, folderFilter, sidebarSearch, showArchived]);

  const toggleChatFlag = (chatId, flag) => {
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, [flag]: !c[flag] } : c)));
  };

  const handleForwardTo = (targetChatId) => {
    if (!forwardingMsg) return;
    const targetRoomId = targetChatId === 'SBF Global Team'
      ? 'global'
      : targetChatId === PAK_LLM_CHAT_ID
        ? PAK_LLM_CHAT_ID
        : targetChatId;
    appendLocalMessage(targetRoomId, {
      id: `fwd-${Date.now()}`,
      text: forwardingMsg.text,
      fileUrl: forwardingMsg.fileUrl || null,
      fileName: forwardingMsg.fileName || null,
      fileType: forwardingMsg.fileType || null,
      forwarded: true,
      senderId: user.uid,
      senderEmail: profile.name || myIdentifier,
      timestamp: Date.now(),
      reactions: {},
    });
    setForwardingMsg(null);
    setActiveChatId(targetChatId);
    setMobileChatOpen(true);
  };

  const handleClearChat = () => {
    const clearedAt = Date.now();
    setMessagesByRoom((prev) => ({ ...prev, [currentRoomId]: [] }));
    setClearedRooms((prev) => ({ ...prev, [currentRoomId]: clearedAt }));
    setShowChatInfo(false);
  };

  const allStarredMessages = useMemo(() => {
    const out = [];
    for (const [room, list] of Object.entries(messagesByRoom)) {
      for (const m of list) {
        if (starredIds[m.id]) out.push({ ...m, room });
      }
    }
    return out;
  }, [messagesByRoom, starredIds]);

  const sharedMediaItems = useMemo(
    () => rawMessages.filter((m) => m.fileUrl || m.audioBase64 || m.audioUrl),
    [rawMessages]
  );

  // In-chat Rust-accelerated search, excluding blocked senders and reported messages
  const visibleMessages = useMemo(() => {
    const filtered = rawMessages.filter(
      (m) => !blockedUsers.includes(m.senderId) && !reportedMsgIds[m.id]
    );
    if (!inChatSearch.trim()) return filtered;
    return searchMessagesFast(filtered, inChatSearch);
  }, [rawMessages, inChatSearch, blockedUsers, reportedMsgIds]);

  const appendLocalMessage = (roomId, msgObj) => {
    setMessagesByRoom((prev) => ({
      ...prev,
      [roomId]: [...(prev[roomId] || []), msgObj],
    }));
  };

  const updateLocalMessage = (roomId, msgId, updater) => {
    setMessagesByRoom((prev) => ({
      ...prev,
      [roomId]: (prev[roomId] || []).map((m) => (m.id === msgId ? updater(m) : m)),
    }));
  };

  const triggerPakLlmReply = async (roomId, userPrompt) => {
    const aiMsgId = `pak-llm-${Date.now()}`;
    appendLocalMessage(roomId, {
      id: aiMsgId,
      text: 'Pak-LLM AI is thinking...',
      senderId: 'pak-llm-ai',
      senderEmail: `Pak-LLM AI (${PAK_LLM_MODEL})`,
      isAi: true,
      incognito: incognitoAI,
      timestamp: Date.now(),
    });

    setIsAILoading(true);
    try {
      const history = (messagesByRoom[roomId] || [])
        .slice(-6)
        .filter((m) => m.text)
        .map((m) => ({
          role: m.isAi ? 'assistant' : 'user',
          content: m.text,
        }));
      history.push({ role: 'user', content: userPrompt });

      await streamPakLlmChat({
        messages: history,
        incognito: incognitoAI,
        onToken: (partial) => {
          updateLocalMessage(roomId, aiMsgId, (m) => ({ ...m, text: partial }));
        },
      });
    } finally {
      setIsAILoading(false);
    }
  };

  const handleSendMessage = async () => {
    const trimmed = message.trim();
    if (!trimmed && !attachment) return;

    if (!isDemo) {
      resumeAudio();
      playMessageSent();
    }

    // Handle Edit Mode
    if (editingMsg) {
      const enc = await encryptMessage(currentRoomId, trimmed);
      updateLocalMessage(currentRoomId, editingMsg.id, (m) => ({
        ...m,
        text: trimmed,
        edited: true,
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        e2eeEngine: enc.engine,
      }));
      if (!isDemo && !isSbfSync) {
        updateDoc(doc(db, 'messages', editingMsg.id), {
          ciphertext: enc.ciphertext,
          iv: enc.iv,
          edited: true,
        }).catch(() => {});
      }
      setEditingMsg(null);
      setMessage('');
      return;
    }

    const msgId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const encrypted = await encryptMessage(currentRoomId, trimmed);
    const expiresAt = disappearingSecs > 0 ? Date.now() + disappearingSecs * 1000 : null;

    const newMsg = {
      id: msgId,
      text: trimmed,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      e2eeEngine: encrypted.engine,
      fileUrl: attachment?.url || null,
      fileName: attachment?.name || null,
      fileType: attachment?.type || null,
      replyTo: replyingTo ? { id: replyingTo.id, sender: replyingTo.senderEmail, text: replyingTo.text } : null,
      senderId: user.uid,
      senderEmail: profile.name || myIdentifier,
      roomId: currentRoomId,
      timestamp: Date.now(),
      expiresAt,
      silent: silentMode,
      viewOnce: viewOnceMode,
      topic: activeTopic,
      reactions: {},
    };

    appendLocalMessage(currentRoomId, newMsg);
    setMessage('');
    setDraftByRoom((prev) => ({ ...prev, [currentRoomId]: '' }));
    setAttachment(null);
    setReplyingTo(null);
    setShowEmojiPicker(false);
    setShowMentionPopup(false);
    setShowQuickReplyPopup(false);
    setViewOnceMode(false);
    setSilentMode(false);

    if (!isDemo && !isSbfSync && !(isAiChat && incognitoAI)) {
      setDoc(doc(db, 'messages', msgId), {
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        e2eeEngine: encrypted.engine,
        fileUrl: newMsg.fileUrl,
        fileName: newMsg.fileName,
        fileType: newMsg.fileType,
        replyTo: newMsg.replyTo,
        senderId: user.uid,
        senderEmail: newMsg.senderEmail,
        roomId: currentRoomId,
        timestamp: serverTimestamp(),
      }).catch(() => {});
    }

    // Trigger Pak-LLM AI in dedicated AI chat OR via @Pak-LLM inline mention
    if (isAiChat) {
      await triggerPakLlmReply(currentRoomId, trimmed);
    } else if (/@pak-llm/i.test(trimmed)) {
      const prompt = trimmed.replace(/@pak-llm/gi, '').trim() || 'As-salamu alaykum, please assist.';
      await triggerPakLlmReply(currentRoomId, prompt);
    }
  };

  const handleQuickCompose = async (action) => {
    setIsAILoading(true);
    try {
      const contextText = action === 'summarize'
        ? rawMessages.slice(-8).map((m) => `${m.senderEmail}: ${m.text}`).join('\n')
        : message;
      const result = await requestPakLlmSuggest({
        action,
        text: contextText,
        context: `Chat: ${activeChatId} on Ummah Sync`,
      });
      setMessage(result);
    } finally {
      setIsAILoading(false);
    }
  };

  const handleReact = (msgId, emoji) => {
    updateLocalMessage(currentRoomId, msgId, (m) => {
      const nextReactions = { ...(m.reactions || {}) };
      nextReactions[emoji] = (nextReactions[emoji] || 0) + 1;
      return { ...m, reactions: nextReactions };
    });
  };

  const handleDeleteMessage = (msgId) => {
    updateLocalMessage(currentRoomId, msgId, (m) => ({
      ...m,
      deleted: true,
      text: 'This message was deleted',
      fileUrl: null,
      audioBase64: null,
      poll: null,
    }));
    if (isSbfSync) {
      if (msgId.startsWith('local-') || msgId.startsWith('voice-') || msgId.startsWith('pak-llm-') || msgId.startsWith('zara-voice-')) {
        // The updated tombstone is persisted by the server sync effect.
      } else {
        deleteSbfMessage(msgId).catch(() => {});
      }
    } else if (!isDemo && !msgId.startsWith('local-')) {
      deleteDoc(doc(db, 'messages', msgId)).catch(() => {});
    }
  };

  // Community safety: block abusive senders locally + in the user's profile
  const handleToggleBlock = async (senderId, senderName) => {
    if (!senderId || senderId === user.uid) return;
    const isBlocked = blockedUsers.includes(senderId);
    const next = isBlocked
      ? blockedUsers.filter((id) => id !== senderId)
      : [...blockedUsers, senderId];
    setBlockedUsers(next);
    if (!isDemo) {
      setDoc(doc(db, 'users', user.uid), { blockedUsers: next }, { merge: true }).catch(() => {});
    }
    if (!isBlocked && senderName) {
      setReportFeedback('');
    }
  };

  const openReportModal = (msg) => {
    setReportTarget(msg);
    setReportReason('Harassment or abuse');
    setReportDetails('');
    setReportFeedback('');
    setShowModal('report');
  };

  const handleSubmitReport = async () => {
    if (!reportTarget) return;
    setReportFeedback('');
    const payload = {
      messageId: reportTarget.id,
      reportedSenderId: reportTarget.senderId || 'unknown',
      reportedSenderName: reportTarget.senderEmail || 'Unknown sender',
      messageText: (reportTarget.text || '').slice(0, 1000),
      roomId: currentRoomId,
      reason: reportReason,
      details: (reportDetails || '').slice(0, 500),
      reporterUid: user.uid,
      createdAt: Date.now(),
      status: 'open',
    };
    try {
      if (!isDemo) {
        await addDoc(collection(db, 'reports'), {
          ...payload,
          timestamp: serverTimestamp(),
        });
      }
      setReportedMsgIds((prev) => ({ ...prev, [reportTarget.id]: true }));
      setReportFeedback(
        isDemo
          ? 'Report recorded in this demo workspace. The message is now hidden.'
          : 'Thank you. Your report was sent to the Ummah Sync moderation team and the message is now hidden.'
      );
    } catch {
      setReportFeedback('Could not send the report right now. Please email saad@sbf-consultancy.net.');
    }
  };

  // Apple App Store 5.1.1(v) / Google Play account deletion requirement
  // Covers Firebase email/phone/Google accounts and SBF Account BFF sessions.
  const handleDeleteAccount = async () => {
    if (deletingAccount) return;
    if (isDemo) {
      if (onDemoLogout) onDemoLogout();
      return;
    }
    setDeletingAccount(true);
    setDeleteError('');
    try {
      const current = auth.currentUser;
      // Google-only accounts must confirm their identity again before Firebase
      // will allow the auth account to be deleted. Abort before removing any data.
      const providers = current?.providerData?.map((p) => p.providerId) || [];
      if (current && providers.includes('google.com') && !providers.includes('password')) {
        try {
          const googleProvider = new GoogleAuthProvider();
          googleProvider.setCustomParameters({ prompt: 'select_account' });
          await reauthenticateWithPopup(current, googleProvider);
        } catch (reauthErr) {
          if (reauthErr?.code === 'auth/popup-closed-by-user' || reauthErr?.code === 'auth/cancelled-popup-request') {
            setDeleteError('Google confirmation was cancelled. Your account was not deleted.');
          } else if (reauthErr?.code === 'auth/popup-blocked') {
            setDeleteError('Please allow pop-ups for this site, then try deleting your account again.');
          } else {
            setDeleteError('Please confirm your Google sign-in to delete your account. Nothing was deleted.');
          }
          return;
        }
      }

      // Remove the user's own messages and profile document first (best effort for
      // SBF BFF sessions, which do not carry a Firebase ID token for Firestore rules).
      try {
        const ownMessages = await getDocs(
          query(collection(db, 'messages'), where('senderId', '==', user.uid))
        );
        const batch = writeBatch(db);
        ownMessages.forEach((docSnap) => batch.delete(docSnap.ref));
        batch.delete(doc(db, 'users', user.uid));
        await batch.commit();
      } catch (cleanupErr) {
        if (current) throw cleanupErr;
      }

      if (current) {
        await deleteUser(current);
        setShowModal(null);
        if (onDemoLogout) onDemoLogout();
      } else {
        logoutSbfSession().catch(() => {});
        if (auth.currentUser) await signOut(auth).catch(() => {});
        setShowModal(null);
        if (onDemoLogout) onDemoLogout();
      }
    } catch (err) {
      if (err?.code === 'auth/requires-recent-login') {
        setDeleteError('For your security, please log out, sign back in, and try deleting your account again.');
      } else {
        setDeleteError('Could not delete your account right now. Please try again or email saad@sbf-consultancy.net.');
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleCreatePoll = () => {
    const q = pollQuestion.trim();
    const opts = pollOptionsText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!q || opts.length < 2) return;
    appendLocalMessage(currentRoomId, {
      id: `poll-${Date.now()}`,
      text: `Poll: ${q}`,
      poll: {
        question: q,
        options: opts.map((label, idx) => ({ id: idx, label, votes: 0, voted: false })),
      },
      senderId: user.uid,
      senderEmail: profile.name || myIdentifier,
      timestamp: Date.now(),
    });
    setPollQuestion('');
    setShowModal(null);
  };

  const handleVotePoll = (msgId, optId) => {
    updateLocalMessage(currentRoomId, msgId, (m) => {
      if (!m.poll) return m;
      return {
        ...m,
        poll: {
          ...m.poll,
          options: m.poll.options.map((o) =>
            o.id === optId ? { ...o, votes: o.voted ? o.votes - 1 : o.votes + 1, voted: !o.voted } : o
          ),
        },
      };
    });
  };

  const openNewChatModal = () => {
    setNewChatType('direct');
    setNewChatName('');
    setNewChatDescription('');
    setNewChatPrivacy('private');
    setNewChatError('');
    setShowModal('newChat');
  };

  const handleCreateChat = (e) => {
    e.preventDefault();
    const clean = newChatName.trim();
    if (!clean) {
      setNewChatError('Please enter a contact, group or channel name to continue.');
      return;
    }
    const prefixMap = {
      direct: '',
      group: 'Group: ',
      channel: 'Channel: ',
      community: 'Community: ',
      secret: 'Secret: ',
    };
    const fullName = `${prefixMap[newChatType] || ''}${clean}`;
    if (!chats.some((c) => c.id === fullName)) {
      setChats((prev) => [
        prev[0],
        {
          id: fullName,
          name: fullName,
          type: newChatType === 'secret' ? 'direct' : newChatType,
          secret: newChatType === 'secret',
          description: newChatDescription.trim(),
          privacy: newChatType === 'channel' || newChatType === 'community' ? newChatPrivacy : 'private',
          pinned: false,
          unread: 0,
        },
        ...prev.slice(1),
      ]);
    }
    setActiveChatId(fullName);
    if (newChatType === 'secret') setDisappearingSecs(60);
    setNewChatName('');
    setNewChatDescription('');
    setNewChatError('');
    setShowModal(null);
    setMobileChatOpen(true);
  };

  const handleProfilePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type?.startsWith('image/')) {
      setUploadError('Please choose an image file for your profile photo.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Profile photo must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setProfile((prev) => ({ ...prev, photoURL: String(reader.result || '') }));
      setUploadError('');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDisableAppLock = async () => {
    try {
      const next = await configureAppLockPin(user.uid, '', {
        autoLockSeconds: appLockCfg.autoLockSeconds,
        lockOnTabBlur: appLockCfg.lockOnTabBlur,
        privacyBlurOnHide: appLockCfg.privacyBlurOnHide,
      });
      setAppLockCfg(next);
      setPinDraft('');
      setPinSaveMsg('App-Lock PIN removed. Set a new PIN anytime to re-enable.');
    } catch (err) {
      setPinSaveMsg(err?.message || 'Could not update App-Lock settings.');
    }
  };

  const handleExportChat = () => {
    try {
      const lines = rawMessages.map((m) => {
        const when = new Date(m.timestamp || Date.now()).toLocaleString();
        const who = m.isAi ? 'Pak-LLM AI' : (m.senderEmail || 'Member');
        const body = m.audioBase64 ? '[Voice note]' : (m.fileName ? `[File: ${m.fileName}] ${m.text || ''}` : (m.text || ''));
        return `[${when}] ${who}: ${body}`;
      });
      const content = `Ummah Sync — Chat export\nConversation: ${activeChatId}\nExported: ${new Date().toLocaleString()}\n\n${lines.join('\n')}\n`;
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ummah-sync-${String(activeChatId).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      trackTelemetryEvent({ actorId: user.uid, eventType: 'chat_exported', category: 'feature', feature: 'export-chat', status: 'ok' });
    } catch {
      // ignore export error
    }
  };

  const handleMarkChatUnread = (chatId) => {
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unread: Math.max(1, c.unread || 0) } : c)));
    setShowChatInfo(false);
    setSidebarTab('chats');
    setFolderFilter('all');
    if (typeof window !== 'undefined' && window.innerWidth <= 768) setMobileChatOpen(false);
  };

  const handleSubmitConsult = async (e) => {
    e?.preventDefault?.();
    const name = consultForm.name.trim();
    const email = consultForm.email.trim();
    const message = consultForm.message.trim();
    if (!name) { setConsultError('Please enter your full name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setConsultError('Please enter a valid email address.'); return; }
    if (message.length < 10) { setConsultError('Please describe your inquiry in at least 10 characters.'); return; }
    setConsultError('');
    setConsultStatus('sending');
    try {
      const res = await fetch('https://formspree.io/f/xjgapbez', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name,
          email,
          organization: consultForm.organization.trim(),
          inquiryType: consultForm.inquiryType,
          message,
          source: 'Ummah Sync — Consult SBF Consultancy (Pvt.) Ltd.',
          _subject: `Ummah Sync consultation: ${consultForm.inquiryType}`,
        }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setConsultRef(`SBF-${Date.now().toString(36).toUpperCase().slice(-6)}`);
      setConsultStatus('success');
    } catch {
      setConsultStatus('error');
      setConsultError('We could not send your request right now. Please check your connection and try again, or email saad@sbf-consultancy.net.');
    }
  };

  useEffect(() => {
    warmPakLlmProxy();
  }, []);

  useEffect(() => {
    if (showModal === 'profile') {
      setSettingsTab('profile');
    }
    if (showModal === 'consult') {
      setConsultStatus('idle');
      setConsultError('');
      setConsultForm((prev) => ({
        ...prev,
        name: prev.name || profile.name || '',
        email: prev.email || user.email || (myIdentifier.includes('@') ? myIdentifier : ''),
      }));
    }
  }, [showModal, profile.name, user.email, myIdentifier]);

  // Load git-pub.space cloud backup settings whenever Settings opens for an SBF session.
  useEffect(() => {
    if (showModal !== 'profile' || !isSbfBackupEligible) return undefined;
    let active = true;
    setBackupLoading(true);
    setBackupError('');
    setBackupMessage('');
    Promise.all([getCloudBackupSettings(), listCloudBackups()])
      .then(([settings, data]) => {
        if (!active) return;
        setBackupSettings(settings);
        setBackupList(data.backups || []);
        setBackupIncludeMedia(settings?.includesMedia !== false);
        setBackupSchedule(settings?.backupSchedule || 'manual');
      })
      .catch((err) => {
        if (active) setBackupError(err?.message || 'Could not load cloud backup settings.');
      })
      .finally(() => {
        if (active) setBackupLoading(false);
      });
    return () => { active = false; };
  }, [showModal, isSbfBackupEligible]);

  // Automatic scheduled backup check when the app opens for an SBF account that
  // has already granted consent (manual schedules are never auto-run).
  useEffect(() => {
    if (!isSbfBackupEligible) return undefined;
    let active = true;
    (async () => {
      try {
        const settings = await getCloudBackupSettings();
        if (!active || !settings?.enabled || settings.backupSchedule === 'manual') return;
        const intervalMs = settings.backupSchedule === 'daily' ? 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
        const lastMs = settings.lastBackupAt ? new Date(settings.lastBackupAt).getTime() : 0;
        if (lastMs && Date.now() - lastMs < intervalMs) return;
        if (!active) return;
        setBackupBusy(true);
        setBackupError('');
        setBackupProgress({ percent: 0, message: 'Running scheduled cloud backup…' });
        const created = await createCloudBackup({
          user,
          profile,
          chats,
          messagesByRoom,
          starredIds,
          callHistory,
          blockedUsers,
          myStatuses,
          includeMedia: settings.includesMedia !== false,
          onProgress: (p) => {
            if (active) setBackupProgress({ percent: p.percent || 0, message: p.message || '' });
          },
        });
        if (active) {
          setBackupSettings(await getCloudBackupSettings());
          setBackupMessage(
            `Scheduled backup complete: ${created.messagesCount} message(s), ${created.mediaCount} media item(s), ${formatBackupBytes(created.totalBytes)}.`
          );
        }
      } catch (err) {
        if (active) setBackupError(err?.message || 'Scheduled backup could not be completed.');
      } finally {
        if (active) {
          setBackupBusy(false);
          setBackupProgress(null);
        }
      }
    })();
    return () => { active = false; };
    // Runs once per signed-in SBF session; changing schedules is handled in Settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSbfBackupEligible, user.uid]);

  const refreshBackupData = async () => {
    const [settings, data] = await Promise.all([getCloudBackupSettings(), listCloudBackups()]);
    setBackupSettings(settings);
    setBackupList(data.backups || []);
    if (settings) {
      setBackupIncludeMedia(settings.includesMedia !== false);
      setBackupSchedule(settings.backupSchedule || 'manual');
    }
  };

  const handleEnableCloudBackup = async () => {
    if (!backupConsent) {
      setBackupError('Please tick the consent box before turning on cloud backup.');
      return;
    }
    setBackupBusy(true);
    setBackupError('');
    setBackupMessage('');
    try {
      const settings = await updateCloudBackupSettings({
        enabled: true,
        includesMedia: backupIncludeMedia,
        backupSchedule: backupSchedule,
        consent: true,
      });
      setBackupSettings(settings);
      setBackupMessage('Cloud backup is on. You can now back up your chats and media to your @git-pub.space account.');
      await refreshBackupData();
    } catch (err) {
      setBackupError(err?.message || 'Could not enable cloud backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleUpdateBackupPreferences = async (updates) => {
    const nextIncludesMedia = updates.includesMedia !== undefined ? updates.includesMedia : backupIncludeMedia;
    const nextSchedule = updates.backupSchedule !== undefined ? updates.backupSchedule : backupSchedule;
    if (updates.includesMedia !== undefined) setBackupIncludeMedia(nextIncludesMedia);
    if (updates.backupSchedule !== undefined) setBackupSchedule(nextSchedule);
    if (!backupSettings?.enabled) return;
    try {
      const settings = await updateCloudBackupSettings({
        enabled: true,
        includesMedia: nextIncludesMedia,
        backupSchedule: nextSchedule,
        consent: false,
      });
      setBackupSettings(settings);
    } catch (err) {
      setBackupError(err?.message || 'Could not save backup preferences.');
    }
  };

  const handleCreateCloudBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    setBackupError('');
    setBackupMessage('');
    setBackupProgress({ percent: 0, message: 'Starting encrypted backup…' });
    try {
      const created = await createCloudBackup({
        user,
        profile,
        chats,
        messagesByRoom,
        starredIds,
        callHistory,
        blockedUsers,
        myStatuses,
        includeMedia: backupIncludeMedia,
        onProgress: (p) => setBackupProgress({ percent: p.percent || 0, message: p.message || '' }),
      });
      await refreshBackupData();
      const skipped = created.skippedMediaCount ? ` (${created.skippedMediaCount} media item(s) could not be read)` : '';
      setBackupMessage(
        `Backup complete: ${created.messagesCount} message(s), ${created.mediaCount} media item(s), ${formatBackupBytes(created.totalBytes)} stored in your git-pub.space account${skipped}.`
      );
    } catch (err) {
      setBackupError(err?.message || 'Backup failed. Please try again.');
    } finally {
      setBackupBusy(false);
      setBackupProgress(null);
    }
  };

  const handleRestoreCloudBackup = async (backupId) => {
    if (backupBusy) return;
    setBackupBusy(true);
    setBackupError('');
    setBackupMessage('');
    setBackupProgress({ percent: 0, message: 'Starting restore…' });
    try {
      const restored = await restoreCloudBackup(backupId, (p) =>
        setBackupProgress({ percent: p.percent || 0, message: p.message || '' })
      );
      const snap = restored.snapshot || {};
      if (snap.profile && typeof snap.profile === 'object') {
        setProfile((prev) => {
          const merged = { ...prev, ...snap.profile };
          document.documentElement.setAttribute('data-theme', merged.theme || 'light');
          return merged;
        });
      }
      if (Array.isArray(snap.chats) && snap.chats.length > 0) {
        setChats(snap.chats);
      }
      if (snap.messagesByRoom && typeof snap.messagesByRoom === 'object') {
        setMessagesByRoom(snap.messagesByRoom);
      }
      if (snap.starredIds && typeof snap.starredIds === 'object') setStarredIds(snap.starredIds);
      if (Array.isArray(snap.callHistory)) setCallHistory(snap.callHistory);
      if (Array.isArray(snap.blockedUsers)) setBlockedUsers(snap.blockedUsers);
      if (Array.isArray(snap.myStatuses)) setMyStatuses(snap.myStatuses);
      const messageCount = Object.values(snap.messagesByRoom || {}).reduce(
        (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
        0
      );
      setBackupMessage(
        `Restored ${messageCount} message(s) and ${restored.restoredMediaCount}/${restored.totalMediaCount} media item(s) from your git-pub.space backup.`
      );
      // Write the restored profile back to Firestore for Firebase-backed sessions (best-effort).
      if (!isDemo && auth.currentUser) {
        setDoc(doc(db, 'users', user.uid), { profile: snap.profile || profile, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
      }
    } catch (err) {
      setBackupError(err?.message || 'Restore failed. Please try again.');
    } finally {
      setBackupBusy(false);
      setBackupProgress(null);
    }
  };

  const handleDeleteCloudBackup = async (backupId) => {
    if (backupBusy) return;
    if (typeof window !== 'undefined' && !window.confirm('Delete this backup permanently from your git-pub.space account?')) return;
    setBackupBusy(true);
    setBackupError('');
    setBackupMessage('');
    try {
      await deleteCloudBackup(backupId);
      await refreshBackupData();
      setBackupMessage('Backup deleted from your git-pub.space account.');
    } catch (err) {
      setBackupError(err?.message || 'Could not delete backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDeleteAllCloudBackups = async () => {
    if (backupBusy) return;
    if (typeof window !== 'undefined' && !window.confirm('Delete ALL backups permanently from your git-pub.space account?')) return;
    setBackupBusy(true);
    setBackupError('');
    setBackupMessage('');
    try {
      await deleteAllCloudBackups();
      await refreshBackupData();
      setBackupMessage('All cloud backups deleted from your git-pub.space account.');
    } catch (err) {
      setBackupError(err?.message || 'Could not delete backups.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSaveProfile = async () => {
    document.documentElement.setAttribute('data-theme', profile.theme);
    const { twoFaPin: _removed, ...safeProfile } = profile;
    let nextLock = appLockCfg;
    if (pinDraft.trim()) {
      try {
        nextLock = await configureAppLockPin(user.uid, pinDraft.trim(), {
          autoLockSeconds: appLockCfg.autoLockSeconds,
          lockOnTabBlur: appLockCfg.lockOnTabBlur,
          privacyBlurOnHide: appLockCfg.privacyBlurOnHide,
        });
        setAppLockCfg(nextLock);
        setPinDraft('');
        setPinSaveMsg('App-Lock PIN saved safely.');
      } catch (err) {
        setPinSaveMsg(err?.message || 'PIN must be 4 to 8 digits.');
        return;
      }
    } else {
      nextLock = saveAppLockConfig(user.uid, appLockCfg);
      setAppLockCfg(nextLock);
    }
    setTelemetryConsent(telemetryEnabled);
    if (!isDemo) {
      setDoc(
        doc(db, 'users', user.uid),
        {
          profile: safeProfile,
          appLock: {
            enabled: nextLock.enabled,
            autoLockSeconds: nextLock.autoLockSeconds,
            lockOnTabBlur: nextLock.lockOnTabBlur,
          },
          telemetryConsent: telemetryEnabled,
        },
        { merge: true }
      ).catch(() => {});
    }
    setShowModal(null);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (BLOCKED_UPLOAD_EXTS.has(ext) || /svg|html|javascript/i.test(file.type || '')) {
      setUploadError('Blocked unsafe file type for your security (NIST/OWASP file policy).');
      trackTelemetryEvent({
        actorId: user.uid,
        eventType: 'blocked_unsafe_upload',
        category: 'security',
        feature: 'attachments',
        status: 'blocked',
        meta: { ext },
      });
      e.target.value = '';
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError('File exceeds 25 MB limit.');
      return;
    }
    trackTelemetryEvent({
      actorId: user.uid,
      eventType: 'attachment_staged',
      category: 'behavior',
      feature: 'attachments',
      status: 'ok',
    });
    if (isDemo) {
      setAttachment({ url: URL.createObjectURL(file), name: file.name, type: file.type });
      return;
    }
    try {
      const sRef = ref(storage, `uploads/${user.uid}/${Date.now()}_${file.name}`);
      const snap = await uploadBytes(sRef, file);
      const url = await getDownloadURL(snap.ref);
      setAttachment({ url, name: file.name, type: file.type });
    } catch {
      setAttachment({ url: URL.createObjectURL(file), name: file.name, type: file.type });
    }
  };

  const createSilentWavDataUrl = () => {
    // Minimal 0.25s valid PCM WAV so voice note playback works reliably even without mic hardware
    return 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
  };

  const startSpeechCapture = () => {
    speechTranscriptRef.current = '';
    const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    if (!SR) return;
    try {
      if (speechRecognitionRef.current) {
        try { speechRecognitionRef.current.abort?.(); } catch { /* ignore */ }
      }
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      const navLang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
      rec.lang = /^ur/i.test(navLang) ? 'ur-PK' : /^en/i.test(navLang) ? navLang : 'en-US';
      rec.onresult = (event) => {
        let text = '';
        for (let i = 0; i < event.results.length; i += 1) {
          text += `${event.results[i][0]?.transcript || ''} `;
        }
        speechTranscriptRef.current = text.trim();
      };
      rec.onerror = () => {};
      rec.onend = () => {
        if (speechRecognitionRef.current === rec) speechRecognitionRef.current = null;
      };
      rec.start();
      speechRecognitionRef.current = rec;
    } catch {
      speechRecognitionRef.current = null;
    }
  };

  const finishSpeechCapture = () => new Promise((resolve) => {
    const rec = speechRecognitionRef.current;
    if (!rec) {
      resolve((speechTranscriptRef.current || '').trim());
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (speechRecognitionRef.current === rec) speechRecognitionRef.current = null;
      resolve((speechTranscriptRef.current || '').trim());
    };
    const timer = setTimeout(finish, 900);
    try {
      rec.onresult = (event) => {
        let text = '';
        for (let i = 0; i < event.results.length; i += 1) {
          text += `${event.results[i][0]?.transcript || ''} `;
        }
        speechTranscriptRef.current = text.trim();
      };
      rec.onend = finish;
      rec.stop();
    } catch {
      finish();
    }
  });

  const triggerZaraVoiceReply = async (roomId, promptTranscript, audioDataUrl) => {
    const aiMsgId = `zara-voice-${Date.now()}`;
    appendLocalMessage(roomId, {
      id: aiMsgId,
      text: 'Zara Voice AI is listening…',
      senderId: 'pak-llm-ai',
      senderEmail: 'Zara Voice AI (Pak-LLM)',
      isAi: true,
      isVoiceAi: true,
      timestamp: Date.now(),
    });
    setIsAILoading(true);
    try {
      let prompt = String(promptTranscript || '').replace(/@pak-llm/gi, '').trim();
      if (!prompt && audioDataUrl) {
        try {
          const tr = await transcribeVoiceWithPakLlm({ audioBase64: audioDataUrl, language: 'en-PK', format: 'json' });
          prompt = String(tr?.transcript || tr?.text || '').trim();
        } catch {
          // fall back to a friendly voice greeting below
        }
      }
      if (!prompt) prompt = 'Assalamu alaikum';

      updateLocalMessage(roomId, aiMsgId, (m) => ({ ...m, text: 'Pak-LLM AI is thinking…' }));
      let fullText = '';
      try {
        const result = await streamPakLlmChat({
          messages: [
            {
              role: 'system',
              content:
                'You are Zara, the professional voice assistant of Pak-LLM AI in Ummah Sync by SBF Consultancy (Pvt.) Ltd. Answer in the same language as the user (clear professional English or Urdu). Reply in 2 to 4 fluent, natural, polite sentences suitable for speaking aloud. Avoid Markdown symbols, tables, emojis, and long lists.',
            },
            { role: 'user', content: prompt },
          ],
          incognito: incognitoAI,
          onToken: (partial) => {
            fullText = partial;
            updateLocalMessage(roomId, aiMsgId, (m) => ({ ...m, text: partial }));
          },
        });
        fullText = String(result?.content || fullText || '').trim();
      } catch {
        // local fallback text keeps the voice turn useful even if the chat proxy is down
      }
      if (!fullText) {
        fullText = `As-salamu alaykum! I am Zara Voice AI (${PAK_LLM_MODEL}). I could not reach the AI service just now — please try again in a moment.`;
      }
      updateLocalMessage(roomId, aiMsgId, (m) => ({ ...m, text: fullText, voiceTranscript: prompt }));

      let audioDataUrl = '';
      let durationSecs = Math.max(1, Math.ceil(fullText.length / 16));
      const voiceProfile = selectVoiceProfile(fullText);
      const spokenScript = prepareVoiceScript(fullText, { profile: voiceProfile });
      try {
        const audio = await synthesizeVoiceWithPakLlm({
          text: spokenScript || fullText,
          language: voiceProfile.language,
          format: 'mp3',
          persona: voiceProfile.persona,
          voice: voiceProfile.voice,
          speed: voiceProfile.speed,
        });
        const b64 = audio?.audio_base64 || audio?.audioBase64;
        if (b64) {
          const raw = String(b64);
          audioDataUrl = raw.startsWith('data:')
            ? raw
            : `data:${String(audio.format || '').startsWith('audio/') ? audio.format : 'audio/mpeg'};base64,${raw}`;
          if (audio.duration_s) durationSecs = audio.duration_s;
        }
      } catch {
        // Browser speech synthesis fallback below
      }

      updateLocalMessage(roomId, aiMsgId, (m) => ({
        ...m,
        text: fullText,
        audioBase64: audioDataUrl || null,
        durationSecs,
        voiceTranscript: prompt,
        voiceProfile: voiceProfile.label,
      }));

      if (!audioDataUrl && typeof window !== 'undefined' && window.speechSynthesis) {
        try {
          const utterance = new SpeechSynthesisUtterance(spokenScript || fullText);
          utterance.lang = voiceProfile.language;
          const preferredVoice =
            window.speechSynthesis.getVoices?.().find((v) => /en-GB/i.test(v.lang) && /female|sophia|google uk english female/i.test(v.name)) ||
            window.speechSynthesis.getVoices?.().find((v) => /^en-GB/i.test(v.lang)) ||
            null;
          if (preferredVoice) utterance.voice = preferredVoice;
          utterance.rate = 0.98;
          window.speechSynthesis.speak(utterance);
        } catch {
          // ignore browser TTS failures
        }
      }
    } finally {
      setIsAILoading(false);
    }
  };

  const handleVoiceNoteReady = async (roomId, audioDataUrl, durationSecs, transcript) => {
    const cleanTranscript = String(transcript || '').trim();
    appendLocalMessage(roomId, {
      id: `voice-${Date.now()}`,
      text: cleanTranscript || 'Voice Note',
      voiceTranscript: cleanTranscript || undefined,
      audioBase64: audioDataUrl,
      durationSecs: Math.max(1, durationSecs || 1),
      senderId: user.uid,
      senderEmail: profile.name || myIdentifier,
      timestamp: Date.now(),
    });
    const isAiRoom = roomId === PAK_LLM_CHAT_ID;
    const mentionsPakLlm = /@pak-llm/i.test(cleanTranscript);
    if (!isAiRoom && !mentionsPakLlm) return;
    await triggerZaraVoiceReply(roomId, cleanTranscript, audioDataUrl);
  };

  const startRecording = async () => {
    recordingRoomRef.current = currentRoomId;
    recordingDurationRef.current = Math.max(1, recordingSeconds || 1);
    startSpeechCapture();
    if (isDemo || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setIsRecording(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks = [];
      recorder.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const roomId = recordingRoomRef.current || currentRoomId;
        const duration = recordingDurationRef.current || recordingSeconds || 1;
        const transcript = speechTranscriptRef.current;
        const reader = new FileReader();
        reader.onloadend = () => {
          handleVoiceNoteReady(roomId, reader.result, duration, transcript);
        };
        reader.readAsDataURL(new Blob(chunks, { type: mimeType }));
      };
      recorder.start(100);
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch {
      // Graceful fallback so user can still test voice notes if mic unavailable
      setIsRecording(true);
    }
  };

  const stopRecording = async () => {
    const roomId = recordingRoomRef.current || currentRoomId;
    const duration = Math.max(1, recordingSeconds || 1);
    const transcript = await finishSpeechCapture();
    speechTranscriptRef.current = transcript;
    recordingDurationRef.current = duration;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      setMediaRecorder(null);
      setIsRecording(false);
    } else if (isRecording) {
      setIsRecording(false);
      await handleVoiceNoteReady(roomId, createSilentWavDataUrl(), duration, transcript);
    }
  };

  const cancelRecording = () => {
    if (speechRecognitionRef.current) {
      try {
        const rec = speechRecognitionRef.current;
        rec.onend = null;
        if (typeof rec.abort === 'function') rec.abort();
        else if (typeof rec.stop === 'function') rec.stop();
      } catch {
        // ignore
      }
      speechRecognitionRef.current = null;
    }
    speechTranscriptRef.current = '';
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.onstop = null;
      mediaRecorder.stop();
      setMediaRecorder(null);
    }
    setIsRecording(false);
  };

  const initiateCall = async (type, isAnswering = false) => {
    setActiveCall(type);
    setIsMuted(false);
    setIsCameraOff(false);
    const isGroup = activeChatObj?.type === 'group' || activeChatObj?.type === 'community' || activeChatId === 'SBF Global Team' || activeChatId.startsWith('Group:');
    trackTelemetryEvent({
      actorId: user.uid,
      eventType: isGroup ? `group_${type}_call_started` : `direct_${type}_call_started`,
      category: 'qa',
      feature: isGroup ? 'group-calls' : 'calls',
      status: 'ok',
    });
    setCallHistory((prev) => [
      { id: `call-${Date.now()}`, peer: activeChatId, type, isGroup, direction: isAnswering ? 'incoming' : 'outgoing', duration: 'Active', timestamp: Date.now() },
      ...prev,
    ]);
    if (isDemo) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
      setCallStream(stream);
      callStreamRef.current = stream;
      const peer = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
      });
      peerRef.current = peer;
      stream.getTracks().forEach((t) => peer.addTrack(t, stream));
      peer.ontrack = (e) => setRemoteStream(e.streams[0]);
      const callTarget = isAnswering ? incomingCallData?.from : (activeChatId === 'SBF Global Team' ? 'global' : activeChatId);
      peer.onicecandidate = (e) => {
        if (e.candidate) socket.emit('ice-candidate', { to: callTarget, from: myIdentifier, candidate: e.candidate });
      };
      if (!isAnswering) {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        socket.emit('call-user', { to: callTarget, from: myIdentifier, type, offer });
      } else if (incomingCallData?.offer) {
        await peer.setRemoteDescription(new RTCSessionDescription(incomingCallData.offer));
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socket.emit('answer-call', { to: incomingCallData.from, from: myIdentifier, answer });
      }
    } catch {
      setActiveCall(null);
    }
  };

  const toggleScreenShare = async () => {
    if (isDemo) { setIsScreenSharing((s) => !s); return; }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = displayStream.getVideoTracks()[0];
      const sender = peerRef.current?.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && screenTrack) sender.replaceTrack(screenTrack);
      setIsScreenSharing(true);
      screenTrack.onended = () => setIsScreenSharing(false);
    } catch {
      setIsScreenSharing(false);
    }
  };

  const endCall = (emitEvent = true) => {
    stopRingtone();
    if (!isDemo) playCallEnded();
    const dur = `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(callSeconds % 60).padStart(2, '0')}`;
    setCallHistory((prev) => prev.map((c, idx) => (idx === 0 && c.duration === 'Active' ? { ...c, duration: dur } : c)));
    setActiveCall(null);
    setIncomingCallData(null);
    setRemoteStream(null);
    setIsScreenSharing(false);
    callStreamRef.current?.getTracks().forEach((t) => t.stop());
    setCallStream(null);
    peerRef.current?.close();
    peerRef.current = null;
    if (emitEvent && !isDemo) {
      socket.emit('end-call', { to: activeChatId === 'SBF Global Team' ? 'global' : activeChatId, from: myIdentifier });
    }
  };

  const postStatus = (type, content) => {
    if (!content) return;
    const entry = {
      id: `st-${Date.now()}`,
      type,
      content,
      bg: statusBg,
      ownerName: profile.name || myIdentifier,
      views: 1,
      timestamp: Date.now(),
    };
    setMyStatuses((prev) => [entry, ...prev]);
    setShowStatusCompose(false);
    setStatusText('');
  };

  const handleLogout = () => {
    setShowAccountMenu(false);
    // Clear the local session immediately so sign-out is never blocked by a
    // cold-started serverless function; SBF cookie revocation completes async.
    if (onDemoLogout) onDemoLogout();
    if (isDemo) return;
    logoutSbfSession().catch(() => {});
  };

  // Inactivity Auto-Lock & Privacy Blur on Tab Hide (NIST / OWASP / PECA)
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        if (appLockCfg.privacyBlurOnHide) setIsPrivacyBlurred(true);
        if (appLockCfg.enabled && appLockCfg.lockOnTabBlur) setIsLockedBy2FA(true);
      } else {
        setIsPrivacyBlurred(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [appLockCfg.enabled, appLockCfg.lockOnTabBlur, appLockCfg.privacyBlurOnHide]);

  useEffect(() => {
    if (!appLockCfg.enabled || !appLockCfg.autoLockSeconds || isLockedBy2FA) return;
    let timer = setTimeout(() => setIsLockedBy2FA(true), appLockCfg.autoLockSeconds * 1000);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIsLockedBy2FA(true), appLockCfg.autoLockSeconds * 1000);
    };
    window.addEventListener('mousemove', reset);
    window.addEventListener('keydown', reset);
    window.addEventListener('touchstart', reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', reset);
      window.removeEventListener('keydown', reset);
      window.removeEventListener('touchstart', reset);
    };
  }, [appLockCfg.enabled, appLockCfg.autoLockSeconds, isLockedBy2FA]);

  // Enterprise App-Lock Screen (salted PBKDF2-SHA256 + 5-attempt brute-force lockout)
  if (isLockedBy2FA && appLockCfg.enabled) {
    return (
      <AppLockScreen
        uid={user.uid}
        displayName={profile.name || myIdentifier}
        onUnlock={() => setIsLockedBy2FA(false)}
        onSignOut={handleLogout}
      />
    );
  }

  const pinnedMessage = rawMessages.find((m) => m.id === pinnedMsgId);
  const zakatResult = calcZakat(zakatForm);
  const updateZakatField = (key, value) => {
    setZakatForm((prev) => ({ ...prev, [key]: value }));
    setZakatCopied(false);
  };
  const zakatSummaryText = () => {
    const c = zakatForm.currency;
    return [
      'Ummah Sync — Zakat calculation',
      `Currency: ${c}`,
      `Total assets: ${formatMoney(zakatResult.totalAssets, c)}`,
      `Liabilities: ${formatMoney(zakatResult.liabilities, c)}`,
      `Net wealth: ${formatMoney(zakatResult.netWealth, c)}`,
      `Nisab threshold (${zakatForm.nisabStandard}): ${formatMoney(zakatResult.nisab, c)}`,
      zakatResult.eligible ? `Zakat due (2.5%): ${formatMoney(zakatResult.due, c)}` : 'Status: Below Nisab — no Zakat due',
    ].join('\n');
  };

  return (
    <div className={`app-container ${mobileChatOpen ? 'chat-open' : ''} ${isPrivacyBlurred ? 'privacy-blurred' : ''}`} onClick={resumeAudio}>
      {/* SIDE TOOLBAR */}
      <div className="side-toolbar">
        <div className={`toolbar-icon ${sidebarTab === 'chats' ? 'active' : ''}`} onClick={() => setSidebarTab('chats')} title="Chats">
          <MessageSquare size={22} />
        </div>
        <div className={`toolbar-icon ${sidebarTab === 'status' ? 'active' : ''}`} onClick={() => setSidebarTab('status')} title="Status">
          <Circle size={22} />
        </div>
        <div className={`toolbar-icon ${sidebarTab === 'calls' ? 'active' : ''}`} onClick={() => setSidebarTab('calls')} title="Calls">
          <Phone size={22} />
        </div>
        <div
          className={`toolbar-icon ${isAiChat ? 'active' : ''}`}
          onClick={() => { setActiveChatId(PAK_LLM_CHAT_ID); setSidebarTab('chats'); setMobileChatOpen(true); }}
          title="Pak-LLM AI"
        >
          <Sparkles size={22} />
        </div>
        <div
          className={`toolbar-icon ${showModal === 'starred' ? 'active' : ''}`}
          data-testid="starred-messages-btn"
          onClick={() => setShowModal('starred')}
          title="Starred Messages"
        >
          <Star size={20} />
        </div>
        <div
          className={`toolbar-icon ${showBusinessSuite ? 'active' : ''}`}
          data-testid="rail-business-suite-btn"
          onClick={() => setShowBusinessSuite(true)}
          title="Business & Organization Suite + Pak-LLM AI Agent"
          style={{ color: '#34d399' }}
        >
          <Briefcase size={20} />
        </div>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {appLockCfg.enabled && (
            <div
              className="toolbar-icon"
              data-testid="instant-lock-btn"
              onClick={() => setIsLockedBy2FA(true)}
              title="Lock App Now (NIST App-Lock)"
            >
              <Lock size={20} />
            </div>
          )}
          {isAdminAccount && (
            <Link
              to="/admin"
              className="toolbar-icon"
              data-testid="open-admin-console-btn"
              title="Admin & Security Console"
              style={{ color: '#fbbf24' }}
            >
              <ShieldCheck size={20} />
            </Link>
          )}
          <div
            className="toolbar-icon"
            data-testid="theme-toggle-btn"
            onClick={() => {
              const nextTheme = profile.theme === 'dark' ? 'light' : 'dark';
              setProfile((p) => ({ ...p, theme: nextTheme }));
              document.documentElement.setAttribute('data-theme', nextTheme);
            }}
            title={profile.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Pak-LLM Dark Obsidian Mode'}
          >
            {profile.theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </div>
          <div className="toolbar-icon" onClick={() => setShowModal('profile')} title="Settings & Privacy">
            <Settings size={21} />
          </div>
          <button
            type="button"
            className="toolbar-icon"
            data-testid="sbf-user-menu-btn"
            aria-label="SBF Account menu"
            aria-expanded={showAccountMenu}
            onClick={() => setShowAccountMenu((v) => !v)}
            title={`SBF Account (${myIdentifier})`}
            style={{ background: 'linear-gradient(135deg, #065f46, #059669)', color: '#fff', border: 'none', borderRadius: '50%', width: 34, height: 34, fontWeight: 800, fontSize: '0.85rem', cursor: 'pointer' }}
          >
            {(profile.name || myIdentifier || 'S').charAt(0).toUpperCase()}
          </button>
          <div className="toolbar-icon" onClick={handleLogout} title="Logout">
            <LogOut size={20} />
          </div>
        </div>
      </div>

      {showAccountMenu && (
        <div className="sbf-account-popover" role="menu" data-testid="sbf-account-popover">
          <div className="sbf-account-popover-head">
            <div className="sbf-account-avatar">
              {(profile.name || myIdentifier || 'S').charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{profile.name || 'SBF Member'}</strong>
              <span>{myIdentifier}</span>
            </div>
          </div>
          <button
            type="button"
            role="menuitem"
            className="sbf-account-menu-btn"
            onClick={() => { setShowAccountMenu(false); setShowModal('profile'); }}
          >
            <Settings size={15} /> Account &amp; Privacy Settings
          </button>
          <button
            type="button"
            role="menuitem"
            className="sbf-account-menu-btn sbf-account-menu-btn--danger"
            data-testid="sbf-menu-signout-btn"
            onClick={handleLogout}
          >
            <LogOut size={15} /> Sign Out of SBF Account
          </button>
        </div>
      )}

      {/* SIDEBAR */}
      <div className="sidebar">
        <div className="sidebar-header" style={{ minHeight: 74 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
            <img src="/logo.png" alt="Ummah Sync" style={{ width: 42, height: 42, borderRadius: 10 }} />
            <div>
              <h1 className="sidebar-title" style={{ fontSize: '1.15rem', margin: 0 }}>Ummah Sync</h1>
              <div style={{ fontSize: '0.68rem', color: '#128C7E', fontWeight: 600 }}>
                Private &amp; Protected
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              data-testid="open-business-suite-btn"
              className="biz-header-pill"
              title="Business & Organization Suite — AI Customer Agent, Catalog, Quick Replies & Broadcasts"
              onClick={() => setShowBusinessSuite(true)}
            >
              <Briefcase size={15} />
              <span>Business</span>
            </button>
            <button
              type="button"
              data-testid="new-chat-btn"
              className="icon-btn"
              title="New Chat / Group / Channel / Community"
              onClick={openNewChatModal}
            >
              <Plus size={21} />
            </button>
            <button
              type="button"
              data-testid="sbf-user-menu-btn"
              aria-label="SBF Account menu"
              aria-expanded={showAccountMenu}
              className="icon-btn"
              title={`SBF Account (${myIdentifier})`}
              onClick={() => setShowAccountMenu((v) => !v)}
              style={{ background: 'linear-gradient(135deg, #065f46, #059669)', color: '#fff', borderRadius: '50%', width: 32, height: 32, fontWeight: 800, fontSize: '0.82rem' }}
            >
              {(profile.name || myIdentifier || 'S').charAt(0).toUpperCase()}
            </button>
            <button type="button" className="icon-btn" title="Settings" onClick={() => setShowModal('profile')}>
              <MoreVertical size={20} />
            </button>
          </div>
        </div>

        {/* Real Search Bar */}
        {sidebarTab === 'chats' && (
          <>
            <div className="search-container">
              <div className="search-box">
                <Search size={16} className="search-icon" />
                <input
                  aria-label="Search chats"
                  placeholder="Search chats, channels, or Pak-LLM..."
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                />
              </div>
            </div>

            {/* Chat Folders */}
            <div className="folder-pills" role="tablist" aria-label="Chat folders">
              {[
                ['all', 'All'],
                ['unread', 'Unread'],
                ['group', 'Groups'],
                ['channel', 'Channels'],
                ['community', 'Communities'],
                ['ai', 'Pak-LLM AI'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`folder-pill ${folderFilter === id ? 'active' : ''}`}
                  onClick={() => setFolderFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Mobile Bottom Tabs */}
        <div className="sidebar-tabs">
          <button type="button" className={`sidebar-tab ${sidebarTab === 'chats' ? 'active' : ''}`} onClick={() => setSidebarTab('chats')}>
            <MessageSquare size={18} className="mobile-only-icon" /><span>Chats</span>
          </button>
          <button type="button" className={`sidebar-tab ${sidebarTab === 'status' ? 'active' : ''}`} onClick={() => setSidebarTab('status')}>
            <Circle size={18} className="mobile-only-icon" /><span>Status</span>
          </button>
          <button type="button" className={`sidebar-tab ${sidebarTab === 'calls' ? 'active' : ''}`} onClick={() => setSidebarTab('calls')}>
            <Phone size={18} className="mobile-only-icon" /><span>Calls</span>
          </button>
          <button type="button" className="sidebar-tab" onClick={() => setShowModal('profile')}>
            <Settings size={18} className="mobile-only-icon" /><span>Settings</span>
          </button>
        </div>

        {/* Chats List */}
        {sidebarTab === 'chats' && (
          <div className="contact-list" data-testid="chat-list">
            {(archivedChats.length > 0 || showArchived) && (
              <div
                className="archived-row"
                data-testid="archived-chats-toggle"
                onClick={() => setShowArchived((v) => !v)}
              >
                <Archive size={16} />
                <span>{showArchived ? '← Back to Active Chats' : `Archived Chats (${archivedChats.length})`}</span>
              </div>
            )}
            {visibleChats.map((c) => {
              const rId = c.id === 'SBF Global Team' ? 'global' : c.id;
              const list = messagesByRoom[rId] || [];
              const last = list[list.length - 1];
              const isPak = c.type === 'ai';
              return (
                <div
                  key={c.id}
                  data-testid={`chat-item-${c.id}`}
                  className={`contact-item ${activeChatId === c.id ? 'active' : ''} ${isPak ? 'pak-llm-chat-row' : ''}`}
                  onClick={() => {
                    setActiveChatId(c.id);
                    setChats((prev) => prev.map((x) => (x.id === c.id ? { ...x, unread: 0 } : x)));
                    setMobileChatOpen(true);
                  }}
                >
                  <div className="avatar" style={isPak ? { background: 'linear-gradient(135deg, #075E54, #128C7E)' } : undefined}>
                    {isPak ? <Sparkles size={18} /> : c.type === 'channel' ? <Radio size={17} /> : c.type === 'community' ? <Users size={17} /> : c.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="contact-info">
                    <div className="contact-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{c.name}</span>
                      {isPak && <span className="pak-llm-badge">Sole AI</span>}
                      {c.pinned && !isPak && <Pin size={11} color="#059669" />}
                      {c.muted && <BellOff size={11} color="#64748b" />}
                      {c.secret && <Lock size={12} color="#075E54" />}
                    </div>
                    <div className="contact-preview">
                      {last ? (last.viewOnce ? '🔒 View-Once message' : last.audioBase64 ? 'Voice Note' : last.text) : 'Tap to open encrypted chat'}
                    </div>
                  </div>
                  <div className="contact-meta">
                    {last?.timestamp && <span className="contact-time">{formatTimestamp(last.timestamp)}</span>}
                    {c.unread > 0 && (
                      <span style={{ background: '#25D366', color: 'white', borderRadius: 999, padding: '1px 6px', fontSize: '0.7rem', fontWeight: 700 }}>
                        {c.unread}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Status Tab */}
        {sidebarTab === 'status' && (
          <div className="contact-list" data-testid="status-tab-panel">
            <div className="status-section">
              <div className="status-section-title">My Status (24h)</div>
              <div className="status-item" data-testid="add-status-trigger" onClick={() => setShowStatusCompose(true)}>
                <div className="status-avatar-wrap">
                  <div className="status-avatar">{(profile.name || 'U').charAt(0).toUpperCase()}</div>
                  <span className="add-status-btn">+</span>
                </div>
                <div className="status-info">
                  <div className="status-name">My Status</div>
                  <div className="status-time">{myStatuses.length ? `${myStatuses.length} active update(s)` : 'Tap to add status update'}</div>
                </div>
              </div>
              {myStatuses.map((st) => (
                <div key={st.id} className="status-item" style={{ justifyContent: 'space-between' }}>
                  <div onClick={() => setViewingStatus({ owner: st.ownerName, items: [st], idx: 0 })} style={{ flex: 1 }}>
                    <div className="status-name">{st.content.slice(0, 32)}</div>
                    <div className="status-time">{formatTimestamp(st.timestamp)} • {st.views} view(s)</div>
                  </div>
                  <button type="button" className="msg-mini-btn" onClick={() => setMyStatuses((p) => p.filter((x) => x.id !== st.id))}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            {contactStatuses.length > 0 && (
              <div className="status-section">
                <div className="status-section-title">Recent Updates</div>
              </div>
            )}
          </div>
        )}

        {/* Calls Tab */}
        {sidebarTab === 'calls' && (
          <div className="contact-list" data-testid="calls-tab-panel" style={{ padding: '8px 0' }}>
            <div className="status-section-title" style={{ padding: '6px 14px' }}>Recent Call History</div>
            {callHistory.map((c) => (
              <div key={c.id} className="contact-item">
                <div className="avatar">{c.peer.charAt(0).toUpperCase()}</div>
                <div className="contact-info">
                  <div className="contact-name">{c.peer}</div>
                  <div className="contact-preview">{c.direction} {c.type} call • {c.duration}</div>
                </div>
                <button type="button" className="icon-btn" onClick={() => { setActiveChatId(c.peer); initiateCall(c.type); }}>
                  {c.type === 'video' ? <Video size={18} /> : <Phone size={18} />}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Floating Pak-LLM AI FAB (Floating AI assistant button) */}
        <button
          type="button"
          className="pak-llm-fab"
          data-testid="pak-llm-fab"
          title="Ask Pak-LLM AI (Sole Sovereign AI)"
          aria-label="Open Pak-LLM AI"
          onClick={() => {
            setActiveChatId(PAK_LLM_CHAT_ID);
            setSidebarTab('chats');
            setMobileChatOpen(true);
          }}
        >
          <Sparkles size={22} />
        </button>

        <div style={{ padding: '8px 12px', borderTop: '1px solid var(--wa-border)', display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => setShowModal('zakat')} style={{ flex: 1, background: '#F0FDF4', color: '#166534', fontSize: '0.76rem', padding: '7px', borderRadius: 8, fontWeight: 600, border: 'none', cursor: 'pointer' }}>Zakat</button>
          <button type="button" onClick={() => setShowModal('consult')} style={{ flex: 1, background: '#EFF6FF', color: '#1E3A8A', fontSize: '0.76rem', padding: '7px', borderRadius: 8, fontWeight: 600, border: 'none', cursor: 'pointer' }}>Consult SBF</button>
        </div>
      </div>

      {/* CHAT PANEL */}
      <div
        className={`chat-panel ${mobileChatOpen ? 'mobile-open' : ''}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer?.files?.[0];
          if (f) handleFileUpload({ target: { files: [f] } });
        }}
      >
        <div className="chat-header">
          <button type="button" className="icon-btn" aria-label="Back to chats" onClick={() => setMobileChatOpen(false)} style={{ marginRight: 6 }}>
            <ChevronLeft size={22} />
          </button>
          <div className="avatar" style={{ cursor: 'pointer', ...(isAiChat ? { background: 'linear-gradient(135deg, #075E54, #128C7E)' } : {}) }} onClick={() => setShowChatInfo((v) => !v)}>
            {isAiChat ? <Sparkles size={18} /> : activeChatId.charAt(0).toUpperCase()}
          </div>
          <div className="chat-header-info" style={{ cursor: 'pointer' }} onClick={() => setShowChatInfo((v) => !v)}>
            <div className="chat-header-name" data-testid="active-chat-title">{activeChatId}</div>
            <div className="chat-header-status">
              {isAILoading
                ? 'Pak-LLM AI is typing...'
                : isAiChat
                  ? `Pak-LLM AI • ${incognitoAI ? 'Private Mode (Not Saved)' : 'Ready to Help'}`
                  : `Private & encrypted${disappearingSecs ? ` • Clears in ${disappearingSecs}s` : ''}`}
            </div>
          </div>
          <div className="chat-header-actions">
            {isAiChat ? (
              <button
                type="button"
                data-testid="incognito-ai-toggle"
                className="icon-btn"
                title="Toggle Private AI Mode"
                style={{ width: 'auto', padding: '4px 10px', borderRadius: 999, background: incognitoAI ? '#1e293b' : 'rgba(255,255,255,0.15)', color: 'white', fontSize: '0.74rem', gap: 5, display: 'inline-flex', alignItems: 'center' }}
                onClick={() => setIncognitoAI((v) => !v)}
              >
                <EyeOff size={15} /> {incognitoAI ? 'Private ON' : 'Private'}
              </button>
            ) : (
              <>
                <button type="button" data-testid="safety-number-btn" className="icon-btn" title="Verify 60-digit Safety Number" onClick={() => setShowModal('safety')}>
                  <ShieldCheck size={19} />
                </button>
                <button type="button" className="icon-btn" title="Search in chat" onClick={() => setShowInChatSearch((v) => !v)}>
                  <Search size={18} />
                </button>
                <button type="button" className="icon-btn" title="Create Poll" onClick={() => setShowModal('poll')}>
                  <BarChart3 size={18} />
                </button>
                <button type="button" data-testid="voice-call-btn" className="icon-btn" title="Voice Call" onClick={() => initiateCall('voice')}>
                  <Phone size={18} />
                </button>
                <button type="button" data-testid="video-call-btn" className="icon-btn" title="Video Call" onClick={() => initiateCall('video')}>
                  <Video size={18} />
                </button>
                <button type="button" data-testid="chat-info-btn" className="icon-btn" title="Chat Info & Media" onClick={() => setShowChatInfo((v) => !v)}>
                  <Info size={18} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Telegram-Style Group Forum Topics Bar */}
        {(activeChatObj?.type === 'group' || activeChatObj?.type === 'community') && (
          <div className="topics-bar" data-testid="group-topics-bar" role="tablist" aria-label="Group topics">
            {(superset.groupTopics[activeChatId] || ['General', 'Announcements', 'Q&A']).map((topic) => (
              <button
                key={topic}
                type="button"
                role="tab"
                aria-selected={activeTopic === topic}
                data-testid={`topic-pill-${topic}`}
                className={`topic-pill ${activeTopic === topic ? 'active' : ''}`}
                onClick={() => setActiveTopic(topic)}
              >
                <Hash size={12} /> {topic}
              </button>
            ))}
            <button
              type="button"
              className="topic-pill"
              data-testid="add-topic-btn"
              onClick={() => {
                const name = `Topic ${(superset.groupTopics[activeChatId] || ['General', 'Announcements', 'Q&A']).length + 1}`;
                setSuperset((prev) => {
                  const cur = prev.groupTopics[activeChatId] || ['General', 'Announcements', 'Q&A'];
                  return { ...prev, groupTopics: { ...prev.groupTopics, [activeChatId]: [...cur, name] } };
                });
                setActiveTopic(name);
              }}
            >
              <Plus size={12} /> Topic
            </button>
            <button
              type="button"
              className="topic-pill"
              data-testid="community-admin-stepup-btn"
              onClick={() =>
                setStepUpRequest({
                  feature: 'community-admin',
                  purpose: 'admin_action',
                  actionLabel: 'Assign Moderator / Update Community Settings',
                  onComplete: (res) => {
                    setCommunityAdminNotice(
                      `Community Admin action verified via ${res?.provider || 'SBF Passkey'} (AAL3) for ${activeChatId}.`
                    );
                  },
                })
              }
            >
              <ShieldCheck size={12} /> Admin Roles
            </button>
          </div>
        )}
        {communityAdminNotice && (
          <div className="superset-feedback" data-testid="community-admin-verified-notice" role="status" style={{ margin: '6px 14px 0' }}>
            <Check size={14} /> <span>{communityAdminNotice}</span>
          </div>
        )}

        {isAiChat && incognitoAI && (
          <div className="incognito-banner" data-testid="incognito-banner">
            <span><EyeOff size={13} style={{ display: 'inline', marginRight: 6 }} />Private AI Mode is on — this conversation will not be saved.</span>
          </div>
        )}

        {showInChatSearch && (
          <div style={{ padding: '6px 12px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: 8, alignItems: 'center' }}>
            <Search size={15} color="#64748b" />
            <input
              aria-label="Search messages in chat"
              placeholder="Search messages in this chat..."
              value={inChatSearch}
              onChange={(e) => setInChatSearch(e.target.value)}
              style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '0.88rem' }}
            />
            {inChatSearch && <button type="button" className="msg-mini-btn" onClick={() => setInChatSearch('')}>Clear</button>}
          </div>
        )}

        {pinnedMessage && (
          <div className="pinned-banner" data-testid="pinned-banner">
            <Pin size={14} /> <strong>Pinned:</strong> <span>{pinnedMessage.text.slice(0, 80)}</span>
            <button type="button" className="msg-mini-btn" style={{ marginLeft: 'auto' }} onClick={() => setPinnedMsgId(null)}>Unpin</button>
          </div>
        )}

        {/* Messages */}
        <div className="message-list" style={profile.wallpaper ? { backgroundImage: `url(${profile.wallpaper})`, backgroundSize: 'cover' } : {}}>
          <div className="system-message">
            {isAiChat
              ? 'Built-in Pak-LLM AI Assistant — SBF Consultancy (Pvt.) Ltd.'
              : 'Messages in this chat are private and encrypted. Tap the shield icon to check your security number.'}
          </div>

          {visibleMessages.map((msg, msgIndex) => {
            const isMe = msg.senderId === user.uid;
            const isRtl = /[\u0600-\u06FF]/.test(msg.text || '');
            const isStreamingAi = msg.isAi && isAILoading && msgIndex === visibleMessages.length - 1;
            return (
              <div
                key={msg.id}
                data-testid="chat-message"
                data-voice-ai={msg.isVoiceAi ? 'true' : undefined}
                className={`message ${isMe ? 'sent' : 'received'} ${msg.isAi ? 'ai-message' : ''}`}
              >
                {!isMe && (
                  <div className="message-sender-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{msg.senderEmail}</span>
                    {msg.isAi && <span className="pak-llm-badge"><Sparkles size={10} /> {msg.isVoiceAi ? 'Zara Voice AI' : 'Pak-LLM AI'}</span>}
                  </div>
                )}

                {msg.replyTo && (
                  <div className="reply-quote">
                    <strong>{msg.replyTo.sender}</strong>: {msg.replyTo.text?.slice(0, 60)}
                  </div>
                )}

                <div
                  className={`message-bubble ${msg.isAi ? 'ai-response-bubble' : ''} ${isStreamingAi ? 'is-streaming' : ''}`}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  data-testid={msg.isVoiceAi ? 'voice-ai-message' : undefined}
                >
                  {msg.forwarded && (
                    <div className="forwarded-tag"><Forward size={11} /> Forwarded</div>
                  )}
                  {msg.isBroadcast && (
                    <div className="forwarded-tag"><Radio size={11} /> Broadcast</div>
                  )}
                  {msg.silent && (
                    <div className="forwarded-tag"><BellOff size={11} /> Silent</div>
                  )}
                  {msg.scheduledDelivered && (
                    <div className="forwarded-tag"><Clock size={11} /> Scheduled</div>
                  )}
                  {msg.deleted ? (
                    <span className="deleted-msg-text">🚫 This message was deleted</span>
                  ) : msg.viewOnce ? (
                    viewOnceState[msg.id] === 'sealed' ? (
                      <span className="deleted-msg-text" data-testid={`view-once-sealed-${msg.id}`}>🔒 Opened • View-Once message</span>
                    ) : viewOnceState[msg.id] === 'open' ? (
                      <div data-testid={`view-once-revealed-${msg.id}`}>
                        <span>{msg.text}</span>
                        <button
                          type="button"
                          className="msg-mini-btn"
                          style={{ marginLeft: 8 }}
                          data-testid={`view-once-close-${msg.id}`}
                          onClick={() => setViewOnceState((prev) => ({ ...prev, [msg.id]: 'sealed' }))}
                        >
                          Done
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="view-once-pill"
                        data-testid={`view-once-open-${msg.id}`}
                        onClick={() => setViewOnceState((prev) => ({ ...prev, [msg.id]: 'open' }))}
                      >
                        <Eye size={15} /> View-Once Message (Tap to open)
                      </button>
                    )
                  ) : msg.catalogItem ? (
                    <div className="catalog-msg-card" data-testid="catalog-message-card">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#059669', fontWeight: 700, fontSize: '0.78rem' }}>
                        <ShoppingBag size={14} /> Business Catalog Item
                      </div>
                      <strong>{msg.catalogItem.title}</strong>
                      <div className="superset-price">
                        {Number(msg.catalogItem.price) > 0 ? `${msg.catalogItem.currency} ${msg.catalogItem.price}` : 'Free'}
                      </div>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#475569' }}>{msg.catalogItem.description}</p>
                      <button
                        type="button"
                        className="msg-mini-btn"
                        style={{ alignSelf: 'flex-start', marginTop: 4 }}
                        onClick={() => setMessage(`As-salamu alaykum, I would like to inquire about "${msg.catalogItem.title}".`)}
                      >
                        Inquire / Order
                      </button>
                    </div>
                  ) : (
                    <>
                      {msg.text && msg.text !== 'Voice Note' && (
                        msg.isAi ? (
                          <MarkdownMessage text={msg.text} className="ai-response-content" />
                        ) : /\|\|.+?\|\|/.test(msg.text) ? (
                          <span>
                            {msg.text.split(/(\|\|.+?\|\|)/g).map((part, pIdx) => {
                              if (part.startsWith('||') && part.endsWith('||')) {
                                const key = `${msg.id}-${pIdx}`;
                                const shown = Boolean(revealedSpoilers[key]);
                                return (
                                  <span
                                    key={key}
                                    role="button"
                                    tabIndex={0}
                                    data-testid="spoiler-token"
                                    className={`spoiler-token ${shown ? 'revealed' : ''}`}
                                    onClick={() => setRevealedSpoilers((prev) => ({ ...prev, [key]: !prev[key] }))}
                                    onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') setRevealedSpoilers((prev) => ({ ...prev, [key]: !prev[key] })); }}
                                  >
                                    {part.slice(2, -2)}
                                  </span>
                                );
                              }
                              return <React.Fragment key={pIdx}>{part}</React.Fragment>;
                            })}
                          </span>
                        ) : (
                          <span>{msg.text}</span>
                        )
                      )}
                      {msg.edited && <em style={{ fontSize: '0.7rem', opacity: 0.7, marginLeft: 6 }}>(edited)</em>}
                    </>
                  )}

                  {msg.poll && (
                    <div className="poll-card" data-testid="poll-card">
                      {msg.poll.options.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          className={`poll-option-btn ${o.voted ? 'voted' : ''}`}
                          onClick={() => handleVotePoll(msg.id, o.id)}
                        >
                          <span>{o.label}</span>
                          <span>{o.votes} vote(s)</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {(msg.audioBase64 || msg.audioUrl) && (
                    <div data-testid="voice-note-bubble" style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, minWidth: 220 }}>
                      <Mic size={15} color="#059669" />
                      <audio
                        controls
                        src={msg.audioBase64 || msg.audioUrl}
                        onPlay={(e) => { e.currentTarget.playbackRate = playbackSpeed; }}
                        style={{ flex: 1, height: 32 }}
                      />
                      <button
                        type="button"
                        data-testid="voice-speed-btn"
                        className="msg-mini-btn"
                        onClick={() => setPlaybackSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
                      >
                        {playbackSpeed}x
                      </button>
                      <button
                        type="button"
                        data-testid="transcribe-voice-btn"
                        className="msg-mini-btn"
                        title="Transcribe with Pak-LLM Voice of Awam"
                        onClick={() => handleTranscribeVoiceNote(msg)}
                      >
                        →A
                      </button>
                    </div>
                  )}
                  {transcriptions[msg.id] && (
                    <div className="voice-transcript-box" data-testid="voice-transcript-box">
                      {transcriptions[msg.id]}
                    </div>
                  )}
                  {msg.isVoiceAi && msg.voiceProfile && (
                    <div className="voice-ai-profile" data-testid="voice-ai-profile">
                      <Sparkles size={11} /> {msg.voiceProfile}
                    </div>
                  )}

                  {msg.fileUrl && (msg.fileType?.startsWith('image/') ? (
                    <img
                      src={msg.fileUrl}
                      alt={msg.fileName || 'attachment'}
                      data-testid="chat-image-attachment"
                      style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 8, marginTop: 4, cursor: 'zoom-in' }}
                      onClick={() => setLightboxImage({ url: msg.fileUrl, name: msg.fileName || 'Image' })}
                    />
                  ) : (
                    <div className="file-bubble" data-testid="chat-file-attachment">
                      <FileText size={16} color="#059669" />
                      <a href={msg.fileUrl} target="_blank" rel="noreferrer">{msg.fileName || 'Download File'}</a>
                    </div>
                  ))}
                </div>

                {/* Reactions */}
                {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                  <div className="reactions-row">
                    {Object.entries(msg.reactions).map(([em, count]) => (
                      <span key={em} className="reaction-chip">{em} {count}</span>
                    ))}
                  </div>
                )}

                {/* Quick Actions */}
                <div className="msg-actions-bar">
                  {QUICK_REACTIONS.map((em) => (
                    <button key={em} type="button" className="msg-mini-btn" onClick={() => handleReact(msg.id, em)}>{em}</button>
                  ))}
                  <button type="button" className="msg-mini-btn" title="Reply" onClick={() => setReplyingTo(msg)}><Reply size={11} /></button>
                  <button type="button" className="msg-mini-btn" title="Forward" onClick={() => setForwardingMsg(msg)}><Forward size={11} /></button>
                  <button type="button" className="msg-mini-btn" title="Copy" onClick={() => navigator.clipboard?.writeText?.(msg.text || '')}><Copy size={11} /></button>
                  <button type="button" className="msg-mini-btn" title="Pin" onClick={() => setPinnedMsgId(msg.id)}><Pin size={11} /></button>
                  <button
                    type="button"
                    className="msg-mini-btn"
                    title="Star"
                    onClick={() => setStarredIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                  >
                    <Star size={11} fill={starredIds[msg.id] ? '#f59e0b' : 'none'} />
                  </button>
                  {isMe ? (
                    <>
                      <button type="button" className="msg-mini-btn" title="Edit" onClick={() => { setEditingMsg(msg); setMessage(msg.text); }}><Edit3 size={11} /></button>
                      <button type="button" className="msg-mini-btn" title="Delete" onClick={() => handleDeleteMessage(msg.id)}><Trash2 size={11} /></button>
                    </>
                  ) : (
                    !String(msg.senderId || '').startsWith('system') && (
                      <>
                        <button
                          type="button"
                          className="msg-mini-btn"
                          title="Report message"
                          aria-label="Report message"
                          onClick={() => openReportModal(msg)}
                        >
                          <Flag size={11} />
                        </button>
                        {!msg.isAi && msg.senderId && msg.senderId !== 'pak-llm-ai' && (
                          <button
                            type="button"
                            className="msg-mini-btn"
                            title={blockedUsers.includes(msg.senderId) ? 'Unblock sender' : 'Block sender'}
                            aria-label={blockedUsers.includes(msg.senderId) ? 'Unblock sender' : 'Block sender'}
                            onClick={() => handleToggleBlock(msg.senderId, msg.senderEmail)}
                          >
                            {blockedUsers.includes(msg.senderId) ? <UserCheck size={11} /> : <UserX size={11} />}
                          </button>
                        )}
                      </>
                    )
                  )}
                </div>

                <div className="message-meta">
                  <span>{formatTimestamp(msg.timestamp)}</span>
                  {isMe && profile.readReceipts && <span className="msg-ticks read"><CheckCheck size={13} /></span>}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Pak-LLM Quick Compose Bar */}
        <div style={{ display: 'flex', gap: 6, padding: '5px 12px', background: 'var(--wa-bg-panel)', overflowX: 'auto', alignItems: 'center' }}>
          <span className="pak-llm-badge"><Sparkles size={11} /> Pak-LLM</span>
          {[
            ['Adab & Greeting', 'islamic_greeting'],
            ['Urdu', 'urdu'],
            ['Formal', 'formal'],
            ['Summarize', 'summarize'],
          ].map(([label, action]) => (
            <button
              key={action}
              type="button"
              data-testid={`ai-chip-${action}`}
              onClick={() => handleQuickCompose(action)}
              disabled={isAILoading}
              style={{ whiteSpace: 'nowrap', fontSize: '0.72rem', padding: '4px 10px', borderRadius: 12, background: '#128C7E', color: 'white', fontWeight: 600, border: 'none', cursor: 'pointer', opacity: isAILoading ? 0.5 : 1 }}
            >
              {isAILoading ? '...' : label}
            </button>
          ))}
          {!isAiChat && (
            <button
              type="button"
              data-testid="ai-chip-mention"
              onClick={() => setMessage((prev) => (prev.startsWith('@Pak-LLM') ? prev : `@Pak-LLM ${prev}`))}
              style={{ whiteSpace: 'nowrap', fontSize: '0.72rem', padding: '4px 10px', borderRadius: 12, background: '#075E54', color: '#fde68a', fontWeight: 700, border: '1px solid #fbbf24', cursor: 'pointer' }}
            >
              @Pak-LLM
            </button>
          )}
        </div>

        {/* Composer */}
        <div className="input-area">
          {(replyingTo || editingMsg) && (
            <div className="attachment-preview" style={{ justifyContent: 'space-between' }}>
              <span>
                {editingMsg ? `Editing message: "${editingMsg.text.slice(0, 40)}"` : `Replying to ${replyingTo.senderEmail}: "${replyingTo.text.slice(0, 40)}"`}
              </span>
              <X size={14} style={{ cursor: 'pointer' }} onClick={() => { setReplyingTo(null); setEditingMsg(null); }} />
            </div>
          )}
          {attachment && (
            <div className="attachment-preview" data-testid="attachment-preview">
              <FileText size={14} /> <span>{attachment.name}</span>
              <X size={14} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setAttachment(null)} />
            </div>
          )}
          {isRecording && (
            <div className="recording-bar" data-testid="recording-bar">
              <span className="recording-dot" />
              <span>Recording voice note… 0:{String(recordingSeconds).padStart(2, '0')}</span>
              <button type="button" data-testid="cancel-recording-btn" className="msg-mini-btn" style={{ marginLeft: 'auto' }} onClick={cancelRecording}>
                Cancel
              </button>
            </div>
          )}
          {/* Telegram + WhatsApp Personal/Business Power Composer Strip */}
          <div className="composer-power-bar" data-testid="composer-power-bar">
            <button
              type="button"
              data-testid="toggle-view-once-btn"
              className={`power-chip ${viewOnceMode ? 'active' : ''}`}
              onClick={() => setViewOnceMode((v) => !v)}
              title="Send View-Once private message"
            >
              <Eye size={12} /> View-Once
            </button>
            <button
              type="button"
              data-testid="toggle-silent-btn"
              className={`power-chip ${silentMode ? 'active' : ''}`}
              onClick={() => setSilentMode((v) => !v)}
              title="Send silently without sound"
            >
              <BellOff size={12} /> Silent
            </button>
            <button
              type="button"
              data-testid="wrap-spoiler-btn"
              className="power-chip"
              onClick={() => {
                const next = message.trim() ? `||${message.trim()}||` : '||Hidden spoiler||';
                setMessage(next);
                setDraftByRoom((prev) => ({ ...prev, [currentRoomId]: next }));
              }}
              title="Hide message behind a tap-to-reveal spoiler"
            >
              <EyeOff size={12} /> Spoiler
            </button>
            <button
              type="button"
              data-testid="schedule-msg-btn"
              className={`power-chip ${showSchedulePicker ? 'active' : ''}`}
              onClick={() => setShowSchedulePicker((v) => !v)}
              title="Schedule message delivery"
            >
              <Clock size={12} /> Schedule {superset.scheduledMessages.length > 0 ? `(${superset.scheduledMessages.length})` : ''}
            </button>
            <button
              type="button"
              className="power-chip"
              onClick={() => setShowBusinessSuite(true)}
              title="Open Catalog, Quick Replies & Broadcasts"
            >
              <Briefcase size={12} /> Business
            </button>
          </div>

          {showSchedulePicker && (
            <div className="composer-power-bar" data-testid="schedule-picker" style={{ background: '#ecfdf5', borderRadius: 10, margin: '0 10px 6px' }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#065f46' }}>Deliver in:</span>
              <button type="button" className="power-chip" data-testid="schedule-2s-btn" onClick={() => handleScheduleMessage(2)}>2 sec (Quick)</button>
              <button type="button" className="power-chip" onClick={() => handleScheduleMessage(60)}>1 min</button>
              <button type="button" className="power-chip" onClick={() => handleScheduleMessage(3600)}>1 hour</button>
            </div>
          )}

          <div className="input-container" style={{ position: 'relative' }}>
            {showQuickReplyPopup && (
              <div className="mention-popup" data-testid="quick-reply-popup">
                {superset.quickReplies
                  .filter((qr) => qr.shortcut.startsWith(message.trim().toLowerCase()) || message.trim() === '/')
                  .map((qr) => (
                    <button
                      key={qr.id}
                      type="button"
                      className="mention-option"
                      data-testid={`qr-option-${qr.shortcut.slice(1)}`}
                      onClick={() => {
                        setMessage(qr.text);
                        setDraftByRoom((prev) => ({ ...prev, [currentRoomId]: qr.text }));
                        setShowQuickReplyPopup(false);
                      }}
                    >
                      <Zap size={15} color="#059669" />
                      <div>
                        <div style={{ fontWeight: 700 }}>{qr.shortcut}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{qr.text.slice(0, 60)}</div>
                      </div>
                    </button>
                  ))}
              </div>
            )}
            {showMentionPopup && !isAiChat && (
              <div className="mention-popup" data-testid="mention-popup">
                <button
                  type="button"
                  className="mention-option"
                  onClick={() => {
                    setMessage((prev) => prev.replace(/@[\w-]*$/, '@Pak-LLM '));
                    setShowMentionPopup(false);
                  }}
                >
                  <Sparkles size={16} color="#075E54" />
                  <div>
                    <div style={{ fontWeight: 700 }}>@Pak-LLM</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Ask Pak-LLM AI in this chat</div>
                  </div>
                </button>
              </div>
            )}

            {showEmojiPicker && (
              <div style={{ position: 'absolute', bottom: '100%', left: 0, zIndex: 25 }}>
                <EmojiPicker onEmojiClick={(e) => setMessage((prev) => prev + e.emoji)} />
              </div>
            )}

            {uploadError && (
              <div data-testid="upload-security-error" style={{ position: 'absolute', bottom: '100%', left: 12, right: 12, marginBottom: 6, background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '0.45rem 0.75rem', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 30 }}>
                <span>{uploadError}</span>
                <button type="button" onClick={() => setUploadError('')} style={{ background: 'none', border: 'none', color: '#991b1b', cursor: 'pointer', fontWeight: 700 }}>×</button>
              </div>
            )}

            <button type="button" className="icon-btn" onClick={() => setShowEmojiPicker((v) => !v)}><Smile size={21} /></button>
            <input type="file" data-testid="file-upload-input" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileUpload} />
            <button type="button" data-testid="attach-file-btn" className="icon-btn" onClick={() => fileInputRef.current?.click()}><Paperclip size={21} /></button>

            <textarea
              className="message-input"
              data-testid="message-composer"
              placeholder={isAiChat ? 'Ask Pak-LLM AI anything (English / اردو)...' : 'Type a message or @Pak-LLM...'}
              rows={1}
              value={message}
              onChange={(e) => {
                const val = e.target.value;
                setMessage(val);
                setDraftByRoom((prev) => ({ ...prev, [currentRoomId]: val }));
                setShowMentionPopup(/(^|\s)@[\w-]*$/.test(val));
                setShowQuickReplyPopup(/^\/[\w-]*$/.test(val.trim()));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
            />

            {message.trim() || attachment ? (
              <button type="button" data-testid="send-message-btn" className="send-btn" onClick={handleSendMessage}>
                <Send size={18} />
              </button>
            ) : isRecording ? (
              <button type="button" data-testid="stop-recording-btn" className="send-btn recording" onClick={stopRecording} title="Send Voice Note">
                <Square size={18} fill="white" />
              </button>
            ) : (
              <button type="button" data-testid="start-recording-btn" className="send-btn" onClick={startRecording} title="Record Voice Note" style={{ background: 'var(--wa-icon)' }}>
                <Mic size={18} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right CONTACT / GROUP INFO DRAWER */}
      {showChatInfo && (
        <aside className="chat-info-drawer" data-testid="chat-info-drawer" aria-label="Chat Info">
          <div className="modal-header">
            <h3>Chat Info</h3>
            <button type="button" style={{ marginLeft: 'auto' }} onClick={() => setShowChatInfo(false)}><X size={20} /></button>
          </div>
          <div className="chat-info-section" style={{ alignItems: 'center', textAlign: 'center' }}>
            <div className="avatar" style={{ width: 72, height: 72, fontSize: '1.6rem' }}>
              {isAiChat ? <Sparkles size={28} /> : activeChatId.charAt(0).toUpperCase()}
            </div>
            <strong style={{ fontSize: '1.08rem' }}>{activeChatId}</strong>
            <span style={{ fontSize: '0.8rem', color: 'var(--wa-text-sub)' }}>
              {isAiChat ? 'Built-in Pak-LLM AI Assistant' : 'Private & encrypted conversation'}
            </span>
            {activeChatObj?.description && (
              <span style={{ fontSize: '0.78rem', color: 'var(--wa-text-sub)', marginTop: 4 }}>{activeChatObj.description}</span>
            )}
            {activeChatObj?.secret && (
              <span className="settings-status-badge" style={{ marginTop: 6 }}><Lock size={11} /> Secret chat · self-destructing</span>
            )}
          </div>
          <div className="chat-info-section">
            <button type="button" data-testid="info-pin-chat" className="btn-secondary" onClick={() => toggleChatFlag(activeChatId, 'pinned')}>
              <Pin size={15} /> {activeChatObj?.pinned ? 'Unpin Chat' : 'Pin Chat to Top'}
            </button>
            <button type="button" data-testid="info-mute-chat" className="btn-secondary" onClick={() => toggleChatFlag(activeChatId, 'muted')}>
              <BellOff size={15} /> {activeChatObj?.muted ? 'Unmute Notifications' : 'Mute Notifications'}
            </button>
            <button type="button" data-testid="info-archive-chat" className="btn-secondary" onClick={() => { toggleChatFlag(activeChatId, 'archived'); setShowChatInfo(false); }}>
              <Archive size={15} /> {activeChatObj?.archived ? 'Unarchive Chat' : 'Archive Chat'}
            </button>
            <button type="button" data-testid="info-mark-unread-btn" className="btn-secondary" onClick={() => handleMarkChatUnread(activeChatId)}>
              <Circle size={15} /> Mark as Unread
            </button>
            <button type="button" data-testid="export-chat-btn" className="btn-secondary" onClick={handleExportChat}>
              <FileText size={15} /> Export Chat (.txt)
            </button>
            <button type="button" data-testid="info-clear-chat" className="btn-secondary" style={{ color: '#991b1b', borderColor: '#fca5a5', background: '#fef2f2' }} onClick={handleClearChat}>
              <Trash2 size={15} /> Clear Messages
            </button>
          </div>
          <div className="chat-info-section">
            <strong style={{ fontSize: '0.84rem' }}>Media, Voice Notes &amp; Files ({sharedMediaItems.length})</strong>
            {sharedMediaItems.length === 0 ? (
              <span style={{ fontSize: '0.8rem', color: 'var(--wa-text-sub)' }}>No shared files in this chat yet.</span>
            ) : (
              sharedMediaItems.map((item) => (
                <div key={item.id} style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {item.audioBase64 ? <Mic size={14} color="#059669" /> : <FileText size={14} color="#059669" />}
                  <span>{item.fileName || 'Voice Note'}</span>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* STATUS COMPOSE MODAL */}
      {showStatusCompose && (
        <div className="modal-overlay" onClick={() => setShowStatusCompose(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add 24h Status Update</h3>
              <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowStatusCompose(false)} />
            </div>
            <div className="modal-body">
              <div style={{ background: statusBg, borderRadius: 10, padding: '1.25rem', minHeight: 120, display: 'flex', alignItems: 'center' }}>
                <textarea
                  aria-label="Status text"
                  placeholder="Share a reminder, Ayah, or update..."
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  style={{ background: 'transparent', border: 'none', color: 'white', textAlign: 'center', fontSize: '1.1rem', width: '100%', resize: 'none', outline: 'none' }}
                  rows={3}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {STATUS_BG_PRESETS.map((c) => (
                  <div key={c} onClick={() => setStatusBg(c)} style={{ width: 28, height: 28, borderRadius: '50%', background: c, cursor: 'pointer', border: statusBg === c ? '3px solid #0f172a' : '2px solid transparent' }} />
                ))}
              </div>
              <button type="button" className="modal-btn" style={{ width: '100%' }} onClick={() => postStatus('text', statusText.trim())}>
                Post Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STATUS VIEWER */}
      {viewingStatus && (
        <div className="status-viewer" onClick={() => setViewingStatus(null)}>
          <div className="status-viewer-header">
            <div style={{ color: 'white', fontWeight: 600 }}>{viewingStatus.owner}</div>
            <button type="button" style={{ marginLeft: 'auto', color: 'white' }} onClick={() => setViewingStatus(null)}><X size={24} /></button>
          </div>
          <div className="status-viewer-content" onClick={(e) => e.stopPropagation()}>
            <div className="status-text-display" style={{ background: viewingStatus.items[0]?.bg || '#128C7E' }}>
              {viewingStatus.items[0]?.content}
            </div>
          </div>
        </div>
      )}

      {/* VOICE / VIDEO CALL OVERLAYS */}
      {activeCall === 'incoming' && incomingCallData && (
        <div className="incoming-call-banner">
          <div className="caller-info">
            <div className="caller-name">{incomingCallData.from}</div>
            <div className="call-type-label">Incoming {incomingCallData.type} call</div>
          </div>
          <button type="button" className="call-reject-btn" onClick={() => endCall(true)}><PhoneOff size={20} /></button>
          <button type="button" className="call-accept-btn" onClick={() => { stopRingtone(); initiateCall(incomingCallData.type || 'voice', true); }}><Phone size={20} /></button>
        </div>
      )}

      {(activeCall === 'voice' || activeCall === 'video') && (
        <div data-testid="active-call-overlay" className={activeCall === 'video' ? 'video-call-overlay' : 'call-overlay'}>
          {activeCall === 'video' && (
            <>
              <video autoPlay playsInline ref={remoteVideoRef} className="remote-video" />
              <video autoPlay playsInline muted ref={localVideoRef} className="local-video-pip" />
            </>
          )}
          <div style={{ textAlign: 'center', zIndex: 5 }}>
            <div className="call-name">{activeChatId}</div>
            <div className="call-status" data-testid="call-status-label">
              {(activeChatObj?.type === 'group' || activeChatObj?.type === 'community' || activeChatId === 'SBF Global Team' || activeChatId.startsWith('Group:'))
                ? `Group ${activeCall} call (E2EE)`
                : `Private ${activeCall} call`} • {String(Math.floor(callSeconds / 60)).padStart(2, '0')}:{String(callSeconds % 60).padStart(2, '0')}
              {isMuted ? ' • Muted' : ''}
              {isCameraOff ? ' • Camera Off' : ''}
              {isScreenSharing ? ' • Screen Sharing' : ''}
            </div>
          </div>
          <div className="call-controls" style={{ zIndex: 5 }}>
            <button type="button" data-testid="call-mute-btn" className={`call-ctrl-btn ${isMuted ? 'active' : ''}`} onClick={() => setIsMuted((v) => !v)} title="Mute">
              {isMuted ? <MicOff size={22} /> : <Mic size={22} />}
            </button>
            {activeCall === 'video' && (
              <>
                <button type="button" data-testid="call-camera-btn" className={`call-ctrl-btn ${isCameraOff ? 'active' : ''}`} onClick={() => setIsCameraOff((v) => !v)} title="Toggle Camera">
                  {isCameraOff ? <VideoOff size={22} /> : <Video size={22} />}
                </button>
                <button type="button" data-testid="call-screen-btn" className={`call-ctrl-btn ${isScreenSharing ? 'active' : ''}`} onClick={toggleScreenShare} title="Share Screen">
                  <MonitorUp size={22} />
                </button>
              </>
            )}
            <button type="button" data-testid="call-end-btn" className="call-end-btn" onClick={() => endCall(true)} title="End Call"><PhoneOff size={24} /></button>
            <button type="button" data-testid="call-speaker-btn" className={`call-ctrl-btn ${speakerMuted ? 'active' : ''}`} onClick={() => { setSpeakerMuted((v) => !v); if (remoteAudioRef.current) remoteAudioRef.current.volume = speakerMuted ? 1 : 0; }} title="Speaker">
              <Volume2 size={22} />
            </button>
          </div>
        </div>
      )}

      {/* FORWARD MESSAGE MODAL */}
      {forwardingMsg && (
        <div className="modal-overlay" onClick={() => setForwardingMsg(null)}>
          <div className="modal-sheet" data-testid="forward-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Forward Message To</h3>
              <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setForwardingMsg(null)} />
            </div>
            <div className="modal-body">
              <div style={{ fontSize: '0.82rem', color: 'var(--wa-text-sub)', padding: '6px 10px', background: 'var(--wa-bg-panel)', borderRadius: 8 }}>
                &ldquo;{forwardingMsg.text?.slice(0, 80)}&rdquo;
              </div>
              {chats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-testid={`forward-target-${c.id}`}
                  className="btn-secondary"
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                  onClick={() => handleForwardTo(c.id)}
                >
                  <Forward size={14} /> {c.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STARRED MESSAGES MODAL */}
      {showModal === 'starred' && (
        <div className="modal-overlay" data-testid="starred-modal-overlay" onClick={() => setShowModal(null)}>
          <div className="modal-sheet starred-sheet" data-testid="starred-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header feature-modal-header">
              <span className="feature-modal-icon" style={{ background: 'rgba(251, 191, 36, 0.16)', color: '#fbbf24' }}>
                <Star size={19} />
              </span>
              <div style={{ flex: 1 }}>
                <h3>Starred Messages ({allStarredMessages.length})</h3>
                <p className="feature-modal-sub">Important messages you saved across your chats.</p>
              </div>
              <button
                type="button"
                className="feature-close-btn"
                data-testid="close-starred-modal-btn"
                aria-label="Close Starred Messages"
                onClick={() => setShowModal(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="modal-body starred-modal-body">
              {allStarredMessages.length === 0 ? (
                <div className="starred-empty-state">
                  <Star size={32} style={{ color: '#fbbf24', opacity: 0.75 }} />
                  <strong>No starred messages yet</strong>
                  <p>Tap the star icon on any message to save it here for quick access.</p>
                </div>
              ) : (
                allStarredMessages.map((m) => (
                  <div key={m.id} className="starred-msg-card" data-testid={`starred-item-${m.id}`}>
                    <div className="starred-msg-top">
                      <span className="starred-msg-sender">{m.senderEmail || m.sender || 'Contact'}</span>
                      <span className="starred-msg-room">{m.room}</span>
                    </div>
                    <div className="starred-msg-text">{m.text || m.fileName || 'Media message'}</div>
                    <div className="starred-msg-actions">
                      <button
                        type="button"
                        className="starred-action-btn"
                        onClick={() => {
                          if (m.room) {
                            setActiveChatId(m.room);
                            setMobileChatOpen(true);
                          }
                          setShowModal(null);
                        }}
                      >
                        Open Chat
                      </button>
                      <button
                        type="button"
                        className="starred-action-btn danger"
                        data-testid={`unstar-item-${m.id}`}
                        onClick={() => {
                          setStarredIds((prev) => {
                            const next = { ...prev };
                            delete next[m.id];
                            return next;
                          });
                        }}
                      >
                        Remove Star
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* IMAGE LIGHTBOX */}
      {lightboxImage && (
        <div className="lightbox-overlay" data-testid="image-lightbox" onClick={() => setLightboxImage(null)}>
          <img src={lightboxImage.url} alt={lightboxImage.name} onClick={(e) => e.stopPropagation()} />
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span style={{ color: '#ecfdf5', fontSize: '0.9rem' }}>{lightboxImage.name}</span>
            <button type="button" className="btn-light" onClick={() => setLightboxImage(null)}>Close</button>
          </div>
        </div>
      )}

      {/* MODALS */}
      {showModal && showModal !== 'starred' && (
        <div className="modal-overlay" onClick={() => setShowModal(null)}>
          <div
            className={`modal-sheet ${
              showModal === 'profile'
                ? 'settings-sheet'
                : showModal === 'newChat'
                  ? 'newchat-sheet'
                  : showModal === 'zakat' || showModal === 'consult'
                    ? 'feature-sheet'
                    : ''
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {showModal === 'newChat' && (
              <div className="newchat-sheet-inner">
                <div className="modal-header feature-modal-header">
                  <span className="feature-modal-icon"><MessageSquare size={19} /></span>
                  <div style={{ flex: 1 }}>
                    <h3>New Conversation</h3>
                    <p className="feature-modal-sub">Choose how you want to connect with your community.</p>
                  </div>
                  <button type="button" className="feature-close-btn" aria-label="Close new conversation" onClick={() => setShowModal(null)}>
                    <X size={20} />
                  </button>
                </div>
                <form className="modal-body newchat-body" onSubmit={handleCreateChat}>
                  <div className="newchat-type-grid" role="group" aria-label="Conversation type">
                    {[
                      { id: 'direct', title: 'Direct chat', desc: '1:1 encrypted', icon: <MessageSquare size={17} /> },
                      { id: 'group', title: 'Group', desc: 'Community circle', icon: <Users size={17} /> },
                      { id: 'channel', title: 'Channel', desc: 'One-way broadcast', icon: <Radio size={17} /> },
                      { id: 'community', title: 'Community', desc: 'Hub for groups', icon: <Globe size={17} /> },
                      { id: 'secret', title: 'Secret chat', desc: '60s self-destruct', icon: <Lock size={17} /> },
                    ].map((type) => (
                      <button
                        key={type.id}
                        type="button"
                        className={`conversation-type-card ${newChatType === type.id ? 'active' : ''}`}
                        data-testid={`new-chat-type-${type.id}`}
                        aria-pressed={newChatType === type.id}
                        onClick={() => { setNewChatType(type.id); setNewChatError(''); }}
                      >
                        <span className="conversation-type-icon">{type.icon}</span>
                        <span>
                          <strong>{type.title}</strong>
                          <small>{type.desc}</small>
                        </span>
                        {newChatType === type.id && <Check size={15} className="conversation-type-check" />}
                      </button>
                    ))}
                  </div>

                  <div className="newchat-field">
                    <label htmlFor="new-chat-name">
                      {newChatType === 'direct' ? 'Contact email, phone or @handle' : 'Conversation name'}
                    </label>
                    <input
                      id="new-chat-name"
                      aria-label="Conversation name"
                      className="modal-input"
                      placeholder={
                        newChatType === 'direct'
                          ? 'name@example.com, +92… or @handle'
                          : newChatType === 'channel'
                            ? 'e.g. Masjid Announcements'
                            : newChatType === 'community'
                              ? 'e.g. Ummah Study Hub'
                              : newChatType === 'secret'
                                ? 'e.g. Imam Consultation'
                                : 'e.g. Weekend Halaqah Group'
                      }
                      value={newChatName}
                      onChange={(e) => { setNewChatName(e.target.value); setNewChatError(''); }}
                      autoFocus
                      required
                    />
                  </div>

                  {newChatType !== 'direct' && (
                    <div className="newchat-field">
                      <label htmlFor="new-chat-description">Description <span className="optional-tag">Optional</span></label>
                      <textarea
                        id="new-chat-description"
                        aria-label="Conversation description"
                        className="modal-input"
                        rows={2}
                        placeholder="What is this conversation about?"
                        value={newChatDescription}
                        onChange={(e) => setNewChatDescription(e.target.value)}
                      />
                    </div>
                  )}

                  {(newChatType === 'channel' || newChatType === 'community') && (
                    <div className="newchat-field">
                      <label>Visibility</label>
                      <div className="newchat-visibility-row" role="group" aria-label="Visibility">
                        {[
                          { id: 'private', title: 'Private', desc: 'Invite only' },
                          { id: 'public', title: 'Discoverable', desc: 'Searchable in community' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`newchat-visibility-btn ${newChatPrivacy === opt.id ? 'active' : ''}`}
                            aria-pressed={newChatPrivacy === opt.id}
                            onClick={() => setNewChatPrivacy(opt.id)}
                          >
                            <strong>{opt.title}</strong>
                            <small>{opt.desc}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="newchat-note">
                    {newChatType === 'secret' ? (
                      <><Lock size={13} /> Messages in a secret chat self-destruct after 60 seconds and are not stored on your backup.</>
                    ) : newChatType === 'channel' ? (
                      <><Radio size={13} /> Only admins can post. Members follow updates and react.</>
                    ) : newChatType === 'community' ? (
                      <><Globe size={13} /> Communities bring announcements, groups and events together.</>
                    ) : (
                      <><ShieldCheck size={13} /> Your conversation stays encrypted and private by default.</>
                    )}
                  </div>

                  {newChatError && <div className="newchat-error" role="alert">{newChatError}</div>}

                  <div className="feature-modal-actions">
                    <button type="button" className="btn-secondary" onClick={() => setShowModal(null)}>Cancel</button>
                    <button
                      type="submit"
                      className="modal-btn feature-primary-btn"
                      data-testid="new-chat-submit-btn"
                      disabled={!newChatName.trim()}
                    >
                      Create &amp; Open
                    </button>
                  </div>
                </form>
              </div>
            )}

            {showModal === 'safety' && (
              <>
                <div className="modal-header">
                  <h3>Verify Safety Number</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <div className="modal-body" data-testid="safety-number-modal">
                  <p style={{ fontSize: '0.86rem', color: '#475569' }}>
                    Compare this 60-digit security number with <strong>{activeChatId}</strong> to confirm your chat is completely private.
                  </p>
                  <div className="safety-grid" data-testid="safety-number-digits">
                    {safetyNumber.split(' ').map((chunk, i) => <span key={i}>{chunk}</span>)}
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>Disappearing Messages Timer</label>
                    <select
                      aria-label="Disappearing timer"
                      className="modal-input"
                      value={disappearingSecs}
                      onChange={(e) => setDisappearingSecs(Number(e.target.value))}
                    >
                      <option value={0}>Off</option>
                      <option value={5}>5 Seconds (Secret Mode)</option>
                      <option value={60}>1 Minute</option>
                      <option value={86400}>24 Hours</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {showModal === 'poll' && (
              <>
                <div className="modal-header">
                  <h3>Create In-Chat Poll</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <div className="modal-body">
                  <input
                    aria-label="Poll question"
                    className="modal-input"
                    placeholder="Question (e.g. Best time for Halaqah?)"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                  />
                  <textarea
                    aria-label="Poll options"
                    className="modal-input"
                    rows={4}
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    placeholder="One option per line"
                  />
                  <button type="button" className="modal-btn" style={{ width: '100%' }} onClick={handleCreatePoll}>Send Poll</button>
                </div>
              </>
            )}

            {showModal === 'profile' && (
              <>
                <div className="modal-header settings-header">
                  <span className="settings-header-icon"><Settings size={19} /></span>
                  <div style={{ flex: 1 }}>
                    <h3>Profile, Privacy &amp; 2FA Settings</h3>
                    <p className="feature-modal-sub">Manage your profile, privacy, security and data.</p>
                  </div>
                  <button type="button" className="feature-close-btn" aria-label="Close settings" data-testid="settings-close-btn" onClick={() => setShowModal(null)}>
                    <X size={20} />
                  </button>
                </div>

                <div className="settings-tabs" role="tablist" aria-label="Settings sections">
                  {[
                    ['profile', 'Profile', <User size={15} />],
                    ['privacy', 'Privacy', <ShieldCheck size={15} />],
                    ['security', 'Security & 2FA', <Lock size={15} />],
                    ['backup', 'Backup', <CloudUpload size={15} />],
                    ['safety', 'Safety', <LifeBuoy size={15} />],
                  ].map(([id, label, icon]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={settingsTab === id}
                      data-testid={`settings-tab-${id}`}
                      className={`settings-tab ${settingsTab === id ? 'active' : ''}`}
                      onClick={() => setSettingsTab(id)}
                    >
                      {icon}<span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="modal-body settings-body">
                  {settingsTab === 'profile' && (
                    <div className="settings-panel" role="tabpanel" data-testid="settings-panel-profile">
                      <div className="settings-card settings-identity-card">
                        <div className="settings-avatar-wrap">
                          {profile.photoURL ? (
                            <img src={profile.photoURL} alt="Profile photo" className="settings-avatar-img" data-testid="settings-profile-photo" />
                          ) : (
                            <div className="settings-avatar-fallback">{(profile.name || myIdentifier || 'S').charAt(0).toUpperCase()}</div>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong>Profile photo</strong>
                            <span className="settings-card-sub">JPG or PNG up to 2 MB</span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                              <button type="button" className="btn-secondary" data-testid="profile-photo-btn" onClick={() => profilePicInputRef.current?.click()}>
                                <Palette size={14} /> Change photo
                              </button>
                              {profile.photoURL && (
                                <button type="button" className="btn-secondary" onClick={() => setProfile((p) => ({ ...p, photoURL: '' }))}>
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        <input type="file" ref={profilePicInputRef} data-testid="profile-photo-input" style={{ display: 'none' }} accept="image/*" onChange={handleProfilePhotoSelect} />
                      </div>

                      <div className="settings-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon"><User size={16} /></span>
                          <div><strong>Your profile</strong><span>How you appear across Ummah Sync</span></div>
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-display-name">Display name</label>
                          <input
                            id="settings-display-name"
                            className="modal-input"
                            placeholder="Display Name"
                            value={profile.name}
                            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                          />
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-about">About</label>
                          <input
                            id="settings-about"
                            className="modal-input"
                            placeholder="About"
                            value={profile.about}
                            onChange={(e) => setProfile({ ...profile, about: e.target.value })}
                          />
                        </div>
                        <div className="settings-field">
                          <label>Appearance</label>
                          <div className="theme-options" role="radiogroup" aria-label="Theme">
                            {[
                              ['light', 'Light', <Sun key="sun" size={16} />, 'Clean daylight palette'],
                              ['dark', 'Dark', <Moon key="moon" size={16} />, 'Low-light emerald obsidian'],
                            ].map(([value, label, icon, desc]) => (
                              <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={profile.theme === value}
                                data-testid={`theme-option-${value}`}
                                className={`theme-option ${profile.theme === value ? 'active' : ''}`}
                                onClick={() => {
                                  setProfile((p) => ({ ...p, theme: value }));
                                  document.documentElement.setAttribute('data-theme', value);
                                }}
                              >
                                <span className="theme-option-icon">{icon}</span>
                                <span><strong>{label}</strong><small>{desc}</small></span>
                                {profile.theme === value && <Check size={15} />}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="settings-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon"><ShieldCheck size={16} /></span>
                          <div><strong>Account</strong><span>{myIdentifier}</span></div>
                        </div>
                        <div className="settings-meta-row"><span>Sign-in</span><strong>{isDemo ? 'Demo session' : (user.provider === 'sbf-account' || user.sub) ? 'SBF Account' : 'Firebase Account'}</strong></div>
                        <div className="settings-meta-row"><span>Encryption</span><strong>End-to-end protected</strong></div>
                        <div className="settings-meta-row"><span>App-Lock 2FA</span><strong>{appLockCfg.enabled ? 'Enabled' : 'Not set'}</strong></div>
                      </div>

                      {uploadError && <div className="settings-inline-error" role="alert">{uploadError}</div>}
                    </div>
                  )}

                  {settingsTab === 'privacy' && (
                    <div className="settings-panel" role="tabpanel" data-testid="settings-panel-privacy">
                      <div className="settings-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon"><ShieldCheck size={16} /></span>
                          <div><strong>Who can see your info</strong><span>Control your visibility across chats</span></div>
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-last-seen">Last seen</label>
                          <select
                            id="settings-last-seen"
                            aria-label="Last Seen Privacy"
                            className="modal-input"
                            value={profile.lastSeenPrivacy}
                            onChange={(e) => setProfile({ ...profile, lastSeenPrivacy: e.target.value })}
                          >
                            <option value="everyone">Everyone</option>
                            <option value="contacts">My contacts</option>
                            <option value="nobody">Nobody</option>
                          </select>
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-photo-privacy">Profile photo</label>
                          <select
                            id="settings-photo-privacy"
                            aria-label="Profile Photo Privacy"
                            className="modal-input"
                            value={profile.profilePhotoPrivacy || 'contacts'}
                            onChange={(e) => setProfile({ ...profile, profilePhotoPrivacy: e.target.value })}
                          >
                            <option value="everyone">Everyone</option>
                            <option value="contacts">My contacts</option>
                            <option value="nobody">Nobody</option>
                          </select>
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-about-privacy">About</label>
                          <select
                            id="settings-about-privacy"
                            aria-label="About Privacy"
                            className="modal-input"
                            value={profile.aboutPrivacy || 'everyone'}
                            onChange={(e) => setProfile({ ...profile, aboutPrivacy: e.target.value })}
                          >
                            <option value="everyone">Everyone</option>
                            <option value="contacts">My contacts</option>
                            <option value="nobody">Nobody</option>
                          </select>
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-online-privacy">Online status</label>
                          <select
                            id="settings-online-privacy"
                            aria-label="Online Status Privacy"
                            className="modal-input"
                            value={profile.onlinePrivacy || 'everyone'}
                            onChange={(e) => setProfile({ ...profile, onlinePrivacy: e.target.value })}
                          >
                            <option value="everyone">Everyone</option>
                            <option value="contacts">My contacts</option>
                            <option value="nobody">Nobody</option>
                          </select>
                        </div>
                      </div>

                      <div className="settings-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon"><MessageSquare size={16} /></span>
                          <div><strong>Conversation privacy</strong><span>Choose how your activity is shared</span></div>
                        </div>
                        <label className="settings-toggle-row">
                          <span><strong>Send read receipts</strong><small>Show blue ticks and read status in chats</small></span>
                          <input
                            type="checkbox"
                            checked={profile.readReceipts}
                            onChange={(e) => setProfile({ ...profile, readReceipts: e.target.checked })}
                          />
                        </label>
                        <label className="settings-toggle-row">
                          <span><strong>Blur chats when app loses focus</strong><small>Hide message previews in the app switcher</small></span>
                          <input
                            type="checkbox"
                            checked={appLockCfg.privacyBlurOnHide}
                            onChange={(e) => setAppLockCfg((prev) => ({ ...prev, privacyBlurOnHide: e.target.checked }))}
                          />
                        </label>
                      </div>

                      <div className="settings-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon"><Database size={16} /></span>
                          <div><strong>Diagnostics &amp; telemetry</strong><span>Privacy-preserving product quality signals</span></div>
                        </div>
                        <label className="settings-toggle-row">
                          <span><strong>Share anonymized QA &amp; reliability telemetry</strong><small>Zero PII · ISO 27701 / PECA aligned</small></span>
                          <input
                            type="checkbox"
                            data-testid="telemetry-consent-toggle"
                            checked={telemetryEnabled}
                            onChange={(e) => { setTelemetryEnabled(e.target.checked); setTelemetryConsent(e.target.checked); }}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {settingsTab === 'security' && (
                    <div className="settings-panel" role="tabpanel" data-testid="settings-panel-security">
                      <div className="settings-card">
                        <div className="settings-card-head" style={{ alignItems: 'flex-start' }}>
                          <span className="settings-card-icon"><Lock size={16} /></span>
                          <div style={{ flex: 1 }}>
                            <strong>App-Lock PIN Protection</strong>
                            <span>Two-step verification for your workspace</span>
                          </div>
                          <span className={`settings-status-badge ${appLockCfg.enabled ? 'is-on' : ''}`}>
                            {appLockCfg.enabled ? 'Active' : 'Not set'}
                          </span>
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-applock-pin">{appLockCfg.enabled ? 'Change App-Lock PIN' : 'Create App-Lock PIN'}</label>
                          <input
                            id="settings-applock-pin"
                            aria-label="Two-Step Verification PIN"
                            data-testid="applock-setup-pin-input"
                            type="password"
                            inputMode="numeric"
                            maxLength={8}
                            className="modal-input"
                            placeholder={appLockCfg.enabled ? 'Enter new 4–8 digit PIN to change' : 'Set 4–8 digit App-Lock PIN'}
                            value={pinDraft}
                            onChange={(e) => { setPinDraft(e.target.value.replace(/\D/g, '')); setPinSaveMsg(''); }}
                          />
                        </div>
                        <div className="settings-field">
                          <label htmlFor="settings-autolock">Auto-lock after inactivity</label>
                          <select
                            id="settings-autolock"
                            aria-label="Auto-lock timer"
                            data-testid="applock-autolock-select"
                            className="modal-input"
                            value={appLockCfg.autoLockSeconds}
                            onChange={(e) => setAppLockCfg((prev) => ({ ...prev, autoLockSeconds: Number(e.target.value) }))}
                          >
                            {AUTO_LOCK_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </div>
                        <label className="settings-toggle-row">
                          <span><strong>Auto-lock on tab switch</strong><small>Lock immediately when you switch tabs or apps</small></span>
                          <input
                            type="checkbox"
                            checked={appLockCfg.lockOnTabBlur}
                            onChange={(e) => setAppLockCfg((prev) => ({ ...prev, lockOnTabBlur: e.target.checked }))}
                          />
                        </label>
                        {pinSaveMsg && (
                          <div className="settings-inline-success" role="status" data-testid="applock-save-message">
                            <Check size={14} />{pinSaveMsg}
                          </div>
                        )}
                        <div className="settings-inline-actions">
                          {(appLockCfg.enabled || pinDraft.length >= 4) && (
                            <button
                              type="button"
                              data-testid="lock-workspace-now-btn"
                              className="btn-secondary"
                              onClick={async () => {
                                if (pinDraft.length >= 4) {
                                  const next = await configureAppLockPin(user.uid, pinDraft, {
                                    autoLockSeconds: appLockCfg.autoLockSeconds,
                                    lockOnTabBlur: appLockCfg.lockOnTabBlur,
                                    privacyBlurOnHide: appLockCfg.privacyBlurOnHide,
                                  });
                                  setAppLockCfg(next);
                                  setPinDraft('');
                                }
                                setShowModal(null);
                                setIsLockedBy2FA(true);
                              }}
                            >
                              <Lock size={14} /> Lock Workspace Now (Test 2FA)
                            </button>
                          )}
                          {appLockCfg.enabled && (
                            <button type="button" className="settings-link-danger" data-testid="disable-applock-btn" onClick={handleDisableAppLock}>
                              Turn off App-Lock
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="settings-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon"><ShieldCheck size={16} /></span>
                          <div><strong>Device permissions</strong><span>Control mic, camera and notification access</span></div>
                        </div>
                        <button
                          type="button"
                          data-testid="open-permissions-from-settings"
                          className="btn-secondary settings-wide-btn"
                          onClick={() => { setShowModal(null); setShowPermissionsWizard(true); }}
                        >
                          Manage App Permissions (Mic, Camera, Alerts)
                        </button>
                        <button
                          type="button"
                          className="btn-secondary settings-wide-btn"
                          onClick={() => setShowModal('safety')}
                        >
                          <ShieldCheck size={15} /> Verify Safety Number
                        </button>
                        <button
                          type="button"
                          className="btn-secondary settings-wide-btn"
                          data-testid="rotate-encryption-key-btn"
                          onClick={() =>
                            setStepUpRequest({
                              feature: 'messaging-encryption-key',
                              purpose: 'step_up',
                              actionLabel: 'Rotate / Export Messaging Encryption Key',
                              onComplete: (res) => {
                                setEncryptionKeyNotice(
                                  `Messaging encryption key rotation authorized via ${res?.provider || 'SBF Passkey'} (AAL3).`
                                );
                              },
                            })
                          }
                        >
                          <KeyRound size={15} /> Rotate / Export Encryption Key (SBF Passkey)
                        </button>
                        {encryptionKeyNotice && (
                          <div className="settings-inline-success" data-testid="encryption-key-verified-notice" role="status">
                            <Check size={14} /> {encryptionKeyNotice}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {settingsTab === 'backup' && (
                    <div className="settings-panel" role="tabpanel" data-testid="settings-panel-backup">
                      <div className="cloud-backup-card" style={{ marginBottom: 14 }} data-testid="device-cloud-backup-card">
                        <div className="cloud-backup-head">
                          <span className="cloud-backup-icon"><CloudUpload size={17} /></span>
                          <div>
                            <strong>Session Restore &amp; Cloud Backup</strong>
                            <span>Resume your exact chat, drafts &amp; history with your consent</span>
                          </div>
                        </div>
                        <label className="cloud-backup-check">
                          <input
                            type="checkbox"
                            data-testid="cloud-backup-consent-toggle"
                            checked={cloudBackupConsent}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              setCloudBackupConsent(enabled);
                              setCloudBackupNotice(enabled ? 'Cloud backup consent enabled.' : 'Switched to device-only persistence.');
                            }}
                          />
                          <span>
                            I consent to back up my chats, session position, drafts, and account activity to secure cloud storage.
                          </span>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
                          <button
                            type="button"
                            className="cloud-backup-primary"
                            data-testid="cloud-backup-now-btn"
                            disabled={!cloudBackupConsent}
                            onClick={async () => {
                              const res = await syncCloudBackup({
                                uid: user.uid,
                                isDemo,
                                snapshot: {
                                  uid: user.uid,
                                  email: user.email || myIdentifier,
                                  displayName: profile.name || myIdentifier,
                                  provider: user.provider || 'sbf-account',
                                  cloudBackupConsent: true,
                                  activeChatId,
                                  sidebarTab,
                                  folderFilter,
                                  draftByRoom,
                                  chats,
                                  messagesByRoom,
                                  starredIds,
                                  pinnedMsgId,
                                  disappearingSecs,
                                  myStatuses,
                                  callHistory,
                                  blockedUsers,
                                  profile,
                                  recentActions: [
                                    { action: 'manual_cloud_backup', detail: `Backed up chat: ${activeChatId}`, timestamp: new Date().toISOString() },
                                  ],
                                },
                              });
                              if (res?.backedUpAt) {
                                setLastCloudBackupAt(res.backedUpAt);
                                setCloudBackupNotice(`Cloud backup saved at ${formatBackupDate(res.backedUpAt)}.`);
                              }
                            }}
                          >
                            <CloudUpload size={15} /> Back Up Now to Cloud
                          </button>
                          <span data-testid="cloud-backup-status" style={{ fontSize: '0.78rem', color: '#065f46', fontWeight: 600 }}>
                            {cloudBackupNotice || (lastCloudBackupAt ? `Last backup: ${formatBackupDate(lastCloudBackupAt)}` : 'Device persistence active')}
                          </span>
                        </div>
                      </div>

                      <div className="cloud-backup-card" data-testid="cloud-backup-section">
                        <div className="cloud-backup-head">
                          <span className="cloud-backup-icon"><CloudUpload size={17} /></span>
                          <div>
                            <strong>Cloud Backup</strong>
                            <span>Encrypted to your @git-pub.space account</span>
                          </div>
                        </div>

                        {!isSbfBackupEligible ? (
                          <p className="cloud-backup-note">
                            Sign in with your SBF Account to back up and restore your profile, chat history, and media on git-pub.space.
                          </p>
                        ) : backupLoading && !backupSettings ? (
                          <p className="cloud-backup-note">Loading backup settings…</p>
                        ) : !backupSettings?.enabled ? (
                          <>
                            <p className="cloud-backup-note">
                              Keep your profile, chat history, and media safely backed up on git-pub.space. Your backup is encrypted and only visible to your SBF Account.
                            </p>
                            <label className="cloud-backup-check">
                              <input
                                type="checkbox"
                                data-testid="backup-consent-checkbox"
                                checked={backupConsent}
                                onChange={(e) => setBackupConsent(e.target.checked)}
                                disabled={backupBusy}
                              />
                              <span>
                                I agree to store my Ummah Sync data on my git-pub.space account. I can delete the backup at any time.
                              </span>
                            </label>
                            <div className="cloud-backup-row">
                              <label className="cloud-backup-check cloud-backup-check--inline">
                                <input
                                  type="checkbox"
                                  data-testid="backup-include-media-checkbox"
                                  checked={backupIncludeMedia}
                                  onChange={(e) => setBackupIncludeMedia(e.target.checked)}
                                  disabled={backupBusy}
                                />
                                <span>Include photos, voice notes, and files</span>
                              </label>
                              <select
                                aria-label="Backup schedule"
                                className="cloud-backup-select"
                                value={backupSchedule}
                                onChange={(e) => setBackupSchedule(e.target.value)}
                                disabled={backupBusy}
                              >
                                <option value="manual">Manual backup</option>
                                <option value="daily">Daily</option>
                                <option value="weekly">Weekly</option>
                              </select>
                            </div>
                            <button
                              type="button"
                              className="cloud-backup-primary"
                              data-testid="enable-backup-btn"
                              disabled={!backupConsent || backupBusy}
                              onClick={handleEnableCloudBackup}
                            >
                              <CloudUpload size={15} /> Turn On Cloud Backup
                            </button>
                          </>
                        ) : (
                          <>
                            <div className="cloud-backup-status-row">
                              <span className="cloud-backup-on-badge">Backup on</span>
                              <span className="cloud-backup-account">{user.email || 'SBF Account'}</span>
                            </div>
                            <p className="cloud-backup-note">
                              Last backup: <strong>{backupSettings.lastBackupAt ? formatBackupDate(backupSettings.lastBackupAt) : 'Never'}</strong>. Backups are encrypted and tied to your git-pub.space account.
                            </p>
                            <div className="cloud-backup-row">
                              <label className="cloud-backup-check cloud-backup-check--inline">
                                <input
                                  type="checkbox"
                                  data-testid="backup-include-media-checkbox"
                                  checked={backupIncludeMedia}
                                  onChange={(e) => handleUpdateBackupPreferences({ includesMedia: e.target.checked })}
                                  disabled={backupBusy}
                                />
                                <span>Include media</span>
                              </label>
                              <select
                                aria-label="Backup schedule"
                                className="cloud-backup-select"
                                data-testid="backup-schedule-select"
                                value={backupSchedule}
                                onChange={(e) => handleUpdateBackupPreferences({ backupSchedule: e.target.value })}
                                disabled={backupBusy}
                              >
                                <option value="manual">Manual</option>
                                <option value="daily">Daily</option>
                                <option value="weekly">Weekly</option>
                              </select>
                            </div>
                            <div className="cloud-backup-actions">
                              <button
                                type="button"
                                className="cloud-backup-primary"
                                data-testid="backup-now-btn"
                                disabled={backupBusy}
                                onClick={handleCreateCloudBackup}
                              >
                                <CloudUpload size={15} /> {backupBusy ? 'Working…' : 'Back Up Now'}
                              </button>
                              {backupList[0] && (
                                <button
                                  type="button"
                                  className="cloud-backup-secondary"
                                  data-testid="restore-latest-backup-btn"
                                  disabled={backupBusy}
                                  onClick={() => handleRestoreCloudBackup(backupList[0].id)}
                                >
                                  <CloudDownload size={15} /> Restore
                                </button>
                              )}
                            </div>
                            {backupList.length > 0 && (
                              <div className="cloud-backup-list" data-testid="backup-history-list">
                                {backupList.slice(0, 5).map((b) => (
                                  <div key={b.id} className="cloud-backup-item">
                                    <div>
                                      <strong>{b.messagesCount} messages · {b.mediaCount} media</strong>
                                      <span>{formatBackupDate(b.completedAt || b.createdAt)} · {formatBackupBytes(b.totalBytes)}</span>
                                    </div>
                                    <div className="cloud-backup-item-actions">
                                      <button
                                        type="button"
                                        data-testid={`restore-backup-${b.id}`}
                                        disabled={backupBusy}
                                        onClick={() => handleRestoreCloudBackup(b.id)}
                                      >
                                        Restore
                                      </button>
                                      <button
                                        type="button"
                                        className="is-danger"
                                        data-testid={`delete-backup-${b.id}`}
                                        disabled={backupBusy}
                                        onClick={() => handleDeleteCloudBackup(b.id)}
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  className="cloud-backup-delete-all"
                                  data-testid="delete-all-backups-btn"
                                  disabled={backupBusy}
                                  onClick={handleDeleteAllCloudBackups}
                                >
                                  Delete all backups
                                </button>
                              </div>
                            )}
                          </>
                        )}

                        {backupProgress && (
                          <div className="cloud-backup-progress" data-testid="backup-progress">
                            <div className="cloud-backup-progress-bar">
                              <span style={{ width: `${Math.max(0, Math.min(100, backupProgress.percent || 0))}%` }} />
                            </div>
                            <span>{backupProgress.message}</span>
                          </div>
                        )}
                        {backupError && (
                          <div className="cloud-backup-alert cloud-backup-alert--error" role="alert" data-testid="backup-error">
                            {backupError}
                            {/SBF Account|session/i.test(backupError) && (
                              <a
                                className="cloud-backup-reconnect"
                                data-testid="backup-reconnect-sbf"
                                href="/api/auth/login?mode=signin&next=%2Fapp"
                              >
                                Reconnect SBF Account
                              </a>
                            )}
                          </div>
                        )}
                        {backupMessage && (
                          <div className="cloud-backup-alert cloud-backup-alert--ok" role="status" data-testid="backup-message">
                            {backupMessage}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {settingsTab === 'safety' && (
                    <div className="settings-panel" role="tabpanel" data-testid="settings-panel-safety">
                      <div className="settings-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon"><LifeBuoy size={16} /></span>
                          <div><strong>Community Safety &amp; Moderation</strong><span>Reports are reviewed by SBF Consultancy (Pvt.) Ltd. moderation within 24 hours.</span></div>
                        </div>
                        <p className="settings-card-text">
                          Use the flag on any message to report abuse. Blocked senders are hidden from you.
                        </p>
                        {blockedUsers.length > 0 ? (
                          <div data-testid="blocked-users-list" className="settings-blocked-list">
                            <div className="settings-blocked-title">Blocked accounts ({blockedUsers.length})</div>
                            {blockedUsers.map((id) => (
                              <div key={id} className="settings-blocked-row">
                                <span>{id}</span>
                                <button type="button" className="msg-mini-btn" onClick={() => handleToggleBlock(id, '')}>Unblock</button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="settings-empty-note" data-testid="blocked-users-empty">No blocked accounts.</div>
                        )}
                        <div className="settings-link-grid">
                          <Link to="/legal/acceptable-use" onClick={() => setShowModal(null)} className="settings-link-card">
                            <ShieldCheck size={15} /> Community Guidelines
                          </Link>
                          <Link to="/legal/terms" onClick={() => setShowModal(null)} className="settings-link-card">
                            <FileText size={15} /> Terms of Service
                          </Link>
                          <Link to="/legal/privacy" onClick={() => setShowModal(null)} className="settings-link-card">
                            <Lock size={15} /> Privacy Policy
                          </Link>
                          <Link to="/legal/ai-policy" onClick={() => setShowModal(null)} className="settings-link-card">
                            <Sparkles size={15} /> AI Policy
                          </Link>
                        </div>
                        <a
                          href="mailto:saad@sbf-consultancy.net?subject=Ummah%20Sync%20Safety%20Report"
                          className="btn-secondary settings-wide-btn"
                          style={{ textDecoration: 'none' }}
                        >
                          <LifeBuoy size={15} /> Contact the Safety Team
                        </a>
                      </div>

                      <div className="settings-card settings-danger-card">
                        <div className="settings-card-head">
                          <span className="settings-card-icon settings-card-icon--danger"><AlertTriangle size={16} /></span>
                          <div><strong>Danger zone</strong><span>Permanent account actions</span></div>
                        </div>
                        <p className="settings-card-text">
                          Deleting your account permanently removes your Ummah Sync profile and messages. This action cannot be undone.
                        </p>
                        <button
                          type="button"
                          data-testid="delete-account-btn"
                          className="settings-danger-btn"
                          onClick={() => { setDeleteError(''); setShowModal('deleteAccount'); }}
                        >
                          Delete Account &amp; Data
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="settings-footer">
                  {settingsTab === 'safety' || settingsTab === 'backup' ? (
                    <>
                      <span className="settings-footer-note">
                        {settingsTab === 'backup' ? 'Backups are encrypted and owner-isolated.' : 'Your safety choices apply immediately.'}
                      </span>
                      <button type="button" className="btn-secondary" onClick={() => setShowModal(null)}>Done</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn-secondary" onClick={() => setShowModal(null)}>Cancel</button>
                      <button type="button" className="modal-btn feature-primary-btn" data-testid="save-settings-btn" onClick={handleSaveProfile}>Save Settings</button>
                    </>
                  )}
                </div>
              </>
            )}

            {showModal === 'zakat' && (
              <>
                <div className="modal-header feature-modal-header">
                  <span className="feature-modal-icon"><Database size={19} /></span>
                  <div style={{ flex: 1 }}>
                    <h3>Zakat Calculator &amp; Contribution</h3>
                    <p className="feature-modal-sub">Estimate 2.5% annual Zakat on your net wealth and coordinate verified Ummah initiatives.</p>
                  </div>
                  <button type="button" className="feature-close-btn" aria-label="Close Zakat calculator" onClick={() => setShowModal(null)}>
                    <X size={20} />
                  </button>
                </div>
                <div className="modal-body zakat-body">
                  <div className="zakat-top-row">
                    <div className="settings-field">
                      <label htmlFor="zakat-currency">Currency</label>
                      <select
                        id="zakat-currency"
                        aria-label="Zakat currency"
                        className="modal-input"
                        value={zakatForm.currency}
                        onChange={(e) => updateZakatField('currency', e.target.value)}
                      >
                        <option value="USD">USD — US Dollar</option>
                        <option value="PKR">PKR — Pakistani Rupee</option>
                        <option value="SAR">SAR — Saudi Riyal</option>
                        <option value="AED">AED — UAE Dirham</option>
                        <option value="GBP">GBP — British Pound</option>
                        <option value="EUR">EUR — Euro</option>
                      </select>
                    </div>
                    <div className="settings-field">
                      <label htmlFor="zakat-nisab-standard">Nisab basis</label>
                      <select
                        id="zakat-nisab-standard"
                        aria-label="Nisab basis"
                        className="modal-input"
                        value={zakatForm.nisabStandard}
                        onChange={(e) => {
                          const next = e.target.value;
                          setZakatForm((prev) => ({
                            ...prev,
                            nisabStandard: next,
                            nisabThreshold: prev.nisabThreshold === '600' || prev.nisabThreshold === '7500'
                              ? (next === 'gold' ? '7500' : '600')
                              : prev.nisabThreshold,
                          }));
                          setZakatCopied(false);
                        }}
                      >
                        <option value="silver">Silver — 612.36g (recommended)</option>
                        <option value="gold">Gold — 87.48g</option>
                      </select>
                    </div>
                  </div>

                  <div className="settings-card zakat-card">
                    <div className="settings-card-head">
                      <span className="settings-card-icon"><Database size={16} /></span>
                      <div>
                        <strong>Zakatable assets</strong>
                        <span>Enter today&apos;s total value in {zakatForm.currency}</span>
                      </div>
                    </div>
                    <div className="zakat-fields-grid">
                      {[
                        ['cash', 'Cash & bank balances', 'Savings, wallets and cash in hand'],
                        ['gold', 'Gold value', 'Jewellery, coins and bullion'],
                        ['silver', 'Silver value', 'Silver jewellery and bullion'],
                        ['investments', 'Investments & shares', 'Stocks, funds, business stock'],
                        ['receivables', 'Money owed to you', 'Loans you expect to be repaid'],
                      ].map(([key, label, hint]) => (
                        <div className="settings-field" key={key}>
                          <label htmlFor={`zakat-${key}`}>{label}</label>
                          <input
                            id={`zakat-${key}`}
                            aria-label={label}
                            type="number"
                            min="0"
                            step="any"
                            inputMode="decimal"
                            className="modal-input"
                            placeholder="0"
                            value={zakatForm[key]}
                            onChange={(e) => updateZakatField(key, e.target.value)}
                          />
                          <small>{hint}</small>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="settings-card zakat-card">
                    <div className="settings-card-head">
                      <span className="settings-card-icon"><AlertTriangle size={16} /></span>
                      <div>
                        <strong>Liabilities &amp; Nisab</strong>
                        <span>Deduct immediate debts and set your Nisab threshold</span>
                      </div>
                    </div>
                    <div className="zakat-fields-grid">
                      <div className="settings-field">
                        <label htmlFor="zakat-liabilities">Debts &amp; immediate dues</label>
                        <input
                          id="zakat-liabilities"
                          aria-label="Debts and immediate dues"
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          className="modal-input"
                          placeholder="0"
                          value={zakatForm.liabilities}
                          onChange={(e) => updateZakatField('liabilities', e.target.value)}
                        />
                        <small>Short-term debts due now</small>
                      </div>
                      <div className="settings-field">
                        <label htmlFor="zakat-nisab">Nisab threshold ({zakatForm.currency})</label>
                        <input
                          id="zakat-nisab"
                          aria-label="Nisab threshold"
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          className="modal-input"
                          placeholder="600"
                          value={zakatForm.nisabThreshold}
                          onChange={(e) => updateZakatField('nisabThreshold', e.target.value)}
                        />
                        <small>Adjust to today&apos;s silver or gold rate</small>
                      </div>
                    </div>
                  </div>

                  <div className={`zakat-result ${zakatResult.eligible ? 'is-due' : 'is-below'}`} data-testid="zakat-result">
                    <div className="zakat-result-head">
                      <span className="zakat-result-icon">
                        {zakatResult.eligible ? <Check size={18} /> : <Info size={18} />}
                      </span>
                      <div>
                        <strong>{zakatResult.eligible ? 'Zakat is due' : 'Below Nisab'}</strong>
                        <span>
                          {zakatResult.eligible
                            ? '2.5% of your net zakatable wealth'
                            : 'No Zakat is due on this calculation right now'}
                        </span>
                      </div>
                    </div>
                    <div className="zakat-due-amount" data-testid="zakat-due-amount">
                      {formatMoney(zakatResult.eligible ? zakatResult.due : 0, zakatForm.currency)}
                    </div>
                    <div className="zakat-breakdown">
                      <div><span>Total assets</span><strong>{formatMoney(zakatResult.totalAssets, zakatForm.currency)}</strong></div>
                      <div><span>Less liabilities</span><strong>{formatMoney(zakatResult.liabilities, zakatForm.currency)}</strong></div>
                      <div><span>Net wealth</span><strong>{formatMoney(zakatResult.netWealth, zakatForm.currency)}</strong></div>
                      <div><span>Nisab threshold</span><strong>{formatMoney(zakatResult.nisab, zakatForm.currency)}</strong></div>
                    </div>
                    <p className="zakat-disclaimer">
                      Zakat is 2.5% of net wealth held for one lunar year (Hawl). This is a helpful estimate — consult a qualified scholar for your specific situation.
                    </p>
                  </div>

                  {zakatCopied && (
                    <div className="settings-inline-success" role="status">
                      <Check size={14} /> Zakat summary copied to clipboard.
                    </div>
                  )}

                  {zakatLedgerNotice && (
                    <div className="settings-inline-success" data-testid="zakat-ledger-verified-notice" role="status">
                      <Check size={14} /> {zakatLedgerNotice}
                    </div>
                  )}

                  <div className="feature-modal-actions zakat-actions" style={{ flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      data-testid="zakat-disburse-btn"
                      onClick={() =>
                        setStepUpRequest({
                          feature: 'donation-and-zakat-ledger',
                          purpose: 'transaction',
                          actionLabel: 'Approve & Disburse Zakat Payout',
                          onComplete: (res) => {
                            setZakatLedgerNotice(
                              `Zakat payout disbursement & ledger export authorized via ${res?.provider || 'SBF Passkey'} (AAL3).`
                            );
                          },
                        })
                      }
                    >
                      <ShieldCheck size={15} /> Approve Payout / Export Ledger (SBF Passkey)
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      data-testid="reset-zakat-btn"
                      onClick={() => {
                        setZakatForm({ cash: '', gold: '', silver: '', investments: '', receivables: '', liabilities: '', nisabStandard: 'silver', nisabThreshold: '600', currency: zakatForm.currency });
                        setZakatCopied(false);
                      }}
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      data-testid="copy-zakat-btn"
                      onClick={async () => {
                        try {
                          await navigator.clipboard?.writeText?.(zakatSummaryText());
                          setZakatCopied(true);
                        } catch {
                          setZakatCopied(false);
                        }
                      }}
                    >
                      <Copy size={14} /> Copy summary
                    </button>
                    <button
                      type="button"
                      className="modal-btn feature-primary-btn"
                      onClick={() => { setShowModal('consult'); }}
                    >
                      Coordinate contribution
                    </button>
                  </div>
                  <button type="button" className="btn-secondary" style={{ width: '100%' }} onClick={() => setShowModal(null)}>
                    Close
                  </button>
                </div>
              </>
            )}

            {showModal === 'consult' && (
              <>
                <div className="modal-header feature-modal-header">
                  <span className="feature-modal-icon"><LifeBuoy size={19} /></span>
                  <div style={{ flex: 1 }}>
                    <h3>Consult SBF Consultancy (Pvt.) Ltd.</h3>
                    <p className="feature-modal-sub">Enterprise white-label &amp; Shariah-compliant communication strategy.</p>
                  </div>
                  <button type="button" className="feature-close-btn" aria-label="Close consultation" onClick={() => setShowModal(null)}>
                    <X size={20} />
                  </button>
                </div>
                <div className="modal-body consult-body">
                  {consultStatus === 'success' ? (
                    <div className="consult-success" data-testid="consult-success" role="status">
                      <span className="consult-success-icon"><Check size={28} /></span>
                      <h4>JazakAllah Khair — Request received</h4>
                      <p>
                        Your inquiry has been sent to SBF Consultancy (Pvt.) Ltd. A member of our team will reply within 1 business day.
                      </p>
                      {consultRef && <span className="consult-ref">Reference: {consultRef}</span>}
                      <div className="feature-modal-actions" style={{ width: '100%' }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            setConsultStatus('idle');
                            setConsultRef('');
                            setConsultForm({ name: profile.name || '', email: user.email || '', organization: '', inquiryType: 'Enterprise messaging', message: '' });
                          }}
                        >
                          Send another
                        </button>
                        <button type="button" className="modal-btn feature-primary-btn" onClick={() => setShowModal(null)}>Close</button>
                      </div>
                    </div>
                  ) : (
                    <form className="consult-form" onSubmit={handleSubmitConsult} data-testid="consult-form" noValidate>
                      <div className="consult-intro">
                        <ShieldCheck size={16} />
                        <span>Tell us about your mosque, school, organization or enterprise requirement. We reply within 1 business day.</span>
                      </div>
                      <div className="consult-grid">
                        <div className="settings-field">
                          <label htmlFor="consult-name">Full name</label>
                          <input id="consult-name" aria-label="Full name" className="modal-input" placeholder="Your full name" value={consultForm.name} onChange={(e) => { setConsultForm((p) => ({ ...p, name: e.target.value })); setConsultError(''); }} required />
                        </div>
                        <div className="settings-field">
                          <label htmlFor="consult-email">Work email</label>
                          <input id="consult-email" aria-label="Work email" type="email" className="modal-input" placeholder="name@organization.com" value={consultForm.email} onChange={(e) => { setConsultForm((p) => ({ ...p, email: e.target.value })); setConsultError(''); }} required />
                        </div>
                      </div>
                      <div className="consult-grid">
                        <div className="settings-field">
                          <label htmlFor="consult-org">Organization <span className="optional-tag">Optional</span></label>
                          <input id="consult-org" aria-label="Organization" className="modal-input" placeholder="Mosque, school or company" value={consultForm.organization} onChange={(e) => setConsultForm((p) => ({ ...p, organization: e.target.value }))} />
                        </div>
                        <div className="settings-field">
                          <label htmlFor="consult-type">Inquiry type</label>
                          <select id="consult-type" aria-label="Inquiry type" className="modal-input" value={consultForm.inquiryType} onChange={(e) => setConsultForm((p) => ({ ...p, inquiryType: e.target.value }))}>
                            <option>Enterprise messaging</option>
                            <option>White-label deployment</option>
                            <option>Shariah-compliant communication strategy</option>
                            <option>Community / Masjid setup</option>
                            <option>Partnership</option>
                            <option>General inquiry</option>
                          </select>
                        </div>
                      </div>
                      <div className="settings-field">
                        <label htmlFor="consult-message">Your inquiry</label>
                        <textarea id="consult-message" aria-label="Your inquiry" className="modal-input" rows={4} placeholder="Describe your inquiry..." value={consultForm.message} onChange={(e) => { setConsultForm((p) => ({ ...p, message: e.target.value })); setConsultError(''); }} required />
                      </div>
                      {consultError && (
                        <div className="newchat-error" role="alert" data-testid="consult-error">
                          {consultError}{' '}
                          <a href="mailto:saad@sbf-consultancy.net?subject=Ummah%20Sync%20Consultation" style={{ textDecoration: 'underline' }}>Email us directly</a>
                        </div>
                      )}
                      <div className="feature-modal-actions">
                        <button type="button" className="btn-secondary" onClick={() => setShowModal(null)} disabled={consultStatus === 'sending'}>Cancel</button>
                        <button type="submit" className="modal-btn feature-primary-btn" data-testid="consult-submit-btn" disabled={consultStatus === 'sending'}>
                          {consultStatus === 'sending' ? 'Sending…' : 'Submit Request'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            )}

            {showModal === 'report' && (
              <>
                <div className="modal-header">
                  <h3>Report Message</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <div className="modal-body">
                  {reportFeedback ? (
                    <>
                      <p data-testid="report-feedback" style={{ fontSize: '0.88rem', color: '#065f46', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '0.7rem', borderRadius: 8 }}>
                        {reportFeedback}
                      </p>
                      <button type="button" className="modal-btn" style={{ width: '100%' }} onClick={() => setShowModal(null)}>Close</button>
                    </>
                  ) : (
                    <>
                      <p style={{ fontSize: '0.84rem', color: '#475569', margin: 0 }}>
                        Report this message to the SBF Consultancy moderation team. The message will be hidden from your view immediately.
                      </p>
                      <select
                        aria-label="Report reason"
                        className="modal-input"
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                      >
                        <option>Harassment or abuse</option>
                        <option>Spam or scam</option>
                        <option>Hate speech or threats</option>
                        <option>Sexual or inappropriate content</option>
                        <option>Misinformation</option>
                        <option>Other</option>
                      </select>
                      <textarea
                        aria-label="Report details"
                        className="modal-input"
                        rows={3}
                        placeholder="Optional details for the moderation team..."
                        value={reportDetails}
                        onChange={(e) => setReportDetails(e.target.value)}
                      />
                      <button
                        type="button"
                        className="modal-btn"
                        data-testid="submit-report-btn"
                        style={{ width: '100%' }}
                        onClick={handleSubmitReport}
                      >
                        Submit Report
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ width: '100%', marginTop: 8 }}
                        onClick={() => setShowModal(null)}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </>
            )}

            {showModal === 'deleteAccount' && (
              <>
                <div className="modal-header">
                  <h3>Delete Account &amp; Data</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <div className="modal-body">
                  <p style={{ fontSize: '0.86rem', color: '#475569', margin: 0 }}>
                    This permanently deletes your Ummah Sync profile and your messages. This action cannot be undone.
                  </p>
                  {deleteError && (
                    <div data-testid="delete-account-error" style={{ backgroundColor: '#FEE2E2', color: '#B91C1C', padding: '0.7rem', borderRadius: 8, fontSize: '0.82rem' }}>
                      {deleteError}
                    </div>
                  )}
                  {!isDemo && (
                    <p style={{ fontSize: '0.76rem', color: '#64748b', margin: 0 }}>
                      For your security, Google accounts confirm with Google and other accounts may be asked to sign in again before deletion.
                    </p>
                  )}
                  <button
                    type="button"
                    className="modal-btn"
                    data-testid="confirm-delete-account-btn"
                    disabled={deletingAccount}
                    style={{ width: '100%', backgroundColor: '#b91c1c' }}
                    onClick={handleDeleteAccount}
                  >
                    {deletingAccount ? 'Deleting...' : 'Delete Permanently'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ width: '100%', marginTop: 8 }}
                    disabled={deletingAccount}
                    onClick={() => setShowModal(null)}
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <BusinessSuiteModal
        open={showBusinessSuite}
        onClose={() => setShowBusinessSuite(false)}
        state={superset}
        setState={setSuperset}
        chats={chats}
        activeChatId={activeChatId}
        userHandle={myIdentifier}
        onSendCatalogItem={handleSendCatalogItem}
        onSendBroadcast={handleSendBroadcast}
      />

      <PermissionsWizard
        open={showPermissionsWizard}
        onClose={() => setShowPermissionsWizard(false)}
      />

      <PasskeyStepUpModal
        open={Boolean(stepUpRequest)}
        feature={stepUpRequest?.feature}
        purpose={stepUpRequest?.purpose}
        actionLabel={stepUpRequest?.actionLabel}
        onClose={() => setStepUpRequest(null)}
        onVerified={(res) => {
          const cb = stepUpRequest?.onComplete;
          setStepUpRequest(null);
          cb?.(res);
        }}
      />

      <audio ref={remoteAudioRef} autoPlay playsInline />
    </div>
  );
}
