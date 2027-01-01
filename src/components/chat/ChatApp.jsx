import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search, MoreVertical, Paperclip, Smile, Send, MessageSquare,
  Phone, Video, ShieldCheck, Sparkles, LogOut, Mic, Square,
  PhoneOff, MicOff, VideoOff, Settings, FileText, X, ChevronLeft,
  Circle, Plus, CheckCheck, Volume2, Lock, KeyRound, EyeOff,
  Pin, Star, BarChart3, Reply, Edit3, Trash2, MonitorUp, Radio, Users, Sun, Moon,
  Flag, UserX, UserCheck, LifeBuoy, Forward, Copy, Archive, BellOff, Info,
  CloudUpload, CloudDownload,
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
  isSbfBackupUser,
  getCloudBackupSettings,
  updateCloudBackupSettings,
  listCloudBackups,
  createCloudBackup,
  restoreCloudBackup,
  deleteCloudBackup,
  deleteAllCloudBackups,
} from '../../services/backup';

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

const formatBackupDate = (value) => {
  if (!value) return 'Never';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export default function ChatApp({ user, isDemo = false, onDemoLogout }) {
  const rawIdentifier = user.email || user.phoneNumber || user.uid;
  const myIdentifier = rawIdentifier.endsWith('@ummah-sync.app')
    ? rawIdentifier.replace('@ummah-sync.app', '')
    : rawIdentifier;

  const [chats, setChats] = useState(DEFAULT_CHATS);
  const [activeChatId, setActiveChatId] = useState('SBF Global Team');
  const [folderFilter, setFolderFilter] = useState('all'); // all | unread | group | channel | community | ai
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [inChatSearch, setInChatSearch] = useState('');
  const [showInChatSearch, setShowInChatSearch] = useState(false);

  const [profile, setProfile] = useState({
    name: user.displayName || myIdentifier,
    about: 'Available • Private & Protected',
    theme: 'light',
    wallpaper: '',
    photoURL: user.photoURL || '',
    lastSeenPrivacy: 'everyone',
    readReceipts: true,
  });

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

  // Messaging state
  const [messagesByRoom, setMessagesByRoom] = useState({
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
  const [message, setMessage] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [pinnedMsgId, setPinnedMsgId] = useState(null);
  const [starredIds, setStarredIds] = useState({});
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  // Status, Calls, Modals
  const [sidebarTab, setSidebarTab] = useState('chats');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [myStatuses, setMyStatuses] = useState([]);
  const [contactStatuses, setContactStatuses] = useState([]);
  const [viewingStatus, setViewingStatus] = useState(null);
  const [showStatusCompose, setShowStatusCompose] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusBg, setStatusBg] = useState('#128C7E');

  const [callHistory, setCallHistory] = useState([
    { id: 'c1', peer: 'SBF Global Team', type: 'voice', direction: 'outgoing', duration: '04:12', timestamp: Date.now() - 3600000 },
  ]);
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
  const [blockedUsers, setBlockedUsers] = useState([]);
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

  const activeChatObj = chats.find((c) => c.id === activeChatId) || chats[0];
  const isAiChat = activeChatId === PAK_LLM_CHAT_ID;
  const currentRoomId = activeChatId === 'SBF Global Team'
    ? 'global'
    : activeChatId === PAK_LLM_CHAT_ID
      ? PAK_LLM_CHAT_ID
      : activeChatId.startsWith('Group:') || activeChatId.startsWith('Channel:') || activeChatId.startsWith('Community:') || activeChatId.startsWith('Secret:')
        ? activeChatId
        : [myIdentifier, activeChatId].sort().join('_');

  const rawMessages = messagesByRoom[currentRoomId] || [];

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

  // Firestore real-time sync (skipped in local sandbox/E2E demo mode)
  useEffect(() => {
    if (isDemo) return;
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
        if (!grouped[rId]) grouped[rId] = [];
        let displayText = data.text || '';
        if (data.ciphertext && data.iv) {
          displayText = await decryptMessage(rId, { ciphertext: data.ciphertext, iv: data.iv });
        }
        grouped[rId].push({ id: docSnap.id, ...data, text: displayText });
      }
      setMessagesByRoom((prev) => ({ ...prev, ...grouped }));
    }, () => {});

    return () => unsub();
  }, [user.uid, isDemo]);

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
    setMessagesByRoom((prev) => ({ ...prev, [currentRoomId]: [] }));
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
      updateLocalMessage(currentRoomId, editingMsg.id, (m) => ({
        ...m,
        text: trimmed,
        edited: true,
      }));
      if (!isDemo && !editingMsg.id.startsWith('local-')) {
        const enc = await encryptMessage(currentRoomId, trimmed);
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
      reactions: {},
    };

    appendLocalMessage(currentRoomId, newMsg);
    setMessage('');
    setAttachment(null);
    setReplyingTo(null);
    setShowEmojiPicker(false);
    setShowMentionPopup(false);

    if (!isDemo && !(isAiChat && incognitoAI)) {
      addDoc(collection(db, 'messages'), {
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
    if (!isDemo && !msgId.startsWith('local-')) {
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

  const handleCreateChat = (e) => {
    e.preventDefault();
    const clean = newChatName.trim();
    if (!clean) return;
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
        { id: fullName, name: fullName, type: newChatType === 'secret' ? 'direct' : newChatType, secret: newChatType === 'secret', pinned: false, unread: 0 },
        ...prev.slice(1),
      ]);
    }
    setActiveChatId(fullName);
    if (newChatType === 'secret') setDisappearingSecs(60);
    setNewChatName('');
    setShowModal(null);
    setMobileChatOpen(true);
  };

  useEffect(() => {
    warmPakLlmProxy();
  }, []);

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
          messages: [{ role: 'user', content: prompt }],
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
      try {
        const language = /[\u0600-\u06FF]/.test(fullText) ? 'ur-PK' : 'en-PK';
        const audio = await synthesizeVoiceWithPakLlm({ text: fullText, language, format: 'mp3' });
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
      }));

      if (!audioDataUrl && typeof window !== 'undefined' && window.speechSynthesis) {
        try {
          const utterance = new SpeechSynthesisUtterance(fullText);
          utterance.lang = /[\u0600-\u06FF]/.test(fullText) ? 'ur-PK' : 'en-US';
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
          className="toolbar-icon"
          data-testid="starred-messages-btn"
          onClick={() => setShowModal('starred')}
          title="Starred Messages"
        >
          <Star size={20} />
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
              data-testid="new-chat-btn"
              className="icon-btn"
              title="New Chat / Group / Channel / Community"
              onClick={() => setShowModal('newChat')}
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
                      {last ? (last.audioBase64 ? 'Voice Note' : last.text) : 'Tap to open encrypted chat'}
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

        {/* Floating Pak-LLM AI FAB (Meta AI-style ring button) */}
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

          {visibleMessages.map((msg) => {
            const isMe = msg.senderId === user.uid;
            const isRtl = /[\u0600-\u06FF]/.test(msg.text || '');
            return (
              <div key={msg.id} data-testid="chat-message" data-voice-ai={msg.isVoiceAi ? 'true' : undefined} className={`message ${isMe ? 'sent' : 'received'}`}>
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
                  className="message-bubble"
                  dir={isRtl ? 'rtl' : 'ltr'}
                  data-testid={msg.isVoiceAi ? 'voice-ai-message' : undefined}
                >
                  {msg.forwarded && (
                    <div className="forwarded-tag"><Forward size={11} /> Forwarded</div>
                  )}
                  {msg.deleted ? (
                    <span className="deleted-msg-text">🚫 This message was deleted</span>
                  ) : (
                    <>
                      {msg.text && msg.text !== 'Voice Note' && <span>{msg.text}</span>}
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
          <div className="input-container" style={{ position: 'relative' }}>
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
                setShowMentionPopup(/(^|\s)@[\w-]*$/.test(val));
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

      {/* WHATSAPP-STYLE RIGHT CONTACT / GROUP INFO DRAWER */}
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
        <div className="modal-overlay" onClick={() => setShowModal(null)}>
          <div className="modal-sheet" data-testid="starred-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Starred Messages ({allStarredMessages.length})</h3>
              <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
            </div>
            <div className="modal-body">
              {allStarredMessages.length === 0 ? (
                <p style={{ fontSize: '0.86rem', color: 'var(--wa-text-sub)' }}>Tap the star icon on any message to save it here.</p>
              ) : (
                allStarredMessages.map((m) => (
                  <div key={m.id} style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--wa-border)' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#059669' }}>{m.senderEmail}</div>
                    <div style={{ fontSize: '0.88rem' }}>{m.text}</div>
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
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            {showModal === 'newChat' && (
              <>
                <div className="modal-header">
                  <h3>New Conversation</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <form className="modal-body" onSubmit={handleCreateChat}>
                  <select aria-label="Conversation type" className="modal-input" value={newChatType} onChange={(e) => setNewChatType(e.target.value)}>
                    <option value="direct">1:1 Encrypted Chat</option>
                    <option value="group">Group Chat</option>
                    <option value="channel">Broadcast Channel (Masjid / Org)</option>
                    <option value="community">Community Hub</option>
                    <option value="secret">Secret Chat (60s Self-Destruct)</option>
                  </select>
                  <input
                    aria-label="Conversation name"
                    className="modal-input"
                    placeholder="Contact email/phone or Group/Channel name"
                    value={newChatName}
                    onChange={(e) => setNewChatName(e.target.value)}
                    required
                  />
                  <button type="submit" className="modal-btn" style={{ width: '100%' }}>Create &amp; Open</button>
                </form>
              </>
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
                <div className="modal-header">
                  <h3>Profile, Privacy &amp; 2FA Settings</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <div className="modal-body">
                  <input type="file" ref={profilePicInputRef} style={{ display: 'none' }} accept="image/*" onChange={handleFileUpload} />
                  <input className="modal-input" placeholder="Display Name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
                  <input className="modal-input" placeholder="About" value={profile.about} onChange={(e) => setProfile({ ...profile, about: e.target.value })} />
                  <select className="modal-input" value={profile.theme} onChange={(e) => setProfile({ ...profile, theme: e.target.value })}>
                    <option value="light">Light Theme</option>
                    <option value="dark">Dark Theme</option>
                  </select>
                  <select aria-label="Last Seen Privacy" className="modal-input" value={profile.lastSeenPrivacy} onChange={(e) => setProfile({ ...profile, lastSeenPrivacy: e.target.value })}>
                    <option value="everyone">Last Seen: Everyone</option>
                    <option value="contacts">Last Seen: My Contacts</option>
                    <option value="nobody">Last Seen: Nobody</option>
                  </select>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
                    <input type="checkbox" checked={profile.readReceipts} onChange={(e) => setProfile({ ...profile, readReceipts: e.target.checked })} />
                    Send Read Receipts (Blue Ticks)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
                    <input
                      type="checkbox"
                      data-testid="telemetry-consent-toggle"
                      checked={telemetryEnabled}
                      onChange={(e) => { setTelemetryEnabled(e.target.checked); setTelemetryConsent(e.target.checked); }}
                    />
                    Share anonymized QA &amp; reliability telemetry (Zero PII, ISO 27701 / PECA)
                  </label>
                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#022c22', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Lock size={14} /> App-Lock PIN Protection
                    </div>
                    <input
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
                    <select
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
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                      <input
                        type="checkbox"
                        checked={appLockCfg.lockOnTabBlur}
                        onChange={(e) => setAppLockCfg((prev) => ({ ...prev, lockOnTabBlur: e.target.checked }))}
                      />
                      Auto-lock immediately when switching tabs
                    </label>
                    {pinSaveMsg && <div style={{ fontSize: '0.78rem', color: '#059669' }}>{pinSaveMsg}</div>}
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
                            });
                            setAppLockCfg(next);
                            setPinDraft('');
                          }
                          setShowModal(null);
                          setIsLockedBy2FA(true);
                        }}
                      >
                        Lock Workspace Now (Test 2FA)
                      </button>
                    )}
                  </div>
                  {uploadError && (
                    <div style={{ fontSize: '0.8rem', color: '#b91c1c', background: '#fef2f2', padding: '0.5rem 0.7rem', borderRadius: 8 }}>
                      {uploadError}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="open-permissions-from-settings"
                    className="btn-secondary"
                    style={{ color: '#022c22', borderColor: '#059669', background: '#ecfdf5' }}
                    onClick={() => { setShowModal(null); setShowPermissionsWizard(true); }}
                  >
                    Manage App Permissions (Mic, Camera, Alerts)
                  </button>
                  <button type="button" className="modal-btn" style={{ width: '100%' }} onClick={handleSaveProfile}>Save Settings</button>

                  {!isDemo && (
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
                  )}

                  <div style={{ borderTop: '1px solid #e2e8f0', marginTop: 4, paddingTop: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.86rem', color: '#022c22', marginBottom: 4 }}>
                      <LifeBuoy size={14} /> Community Safety &amp; Moderation
                    </div>
                    <p style={{ fontSize: '0.76rem', color: '#64748b', margin: '0 0 6px', lineHeight: 1.45 }}>
                      Use the flag on any message to report abuse. Blocked senders are hidden from you.
                      Reports are reviewed by SBF Consultancy (Pvt.) Ltd. moderation within 24 hours.
                    </p>
                    {blockedUsers.length > 0 && (
                      <div style={{ marginBottom: 8 }} data-testid="blocked-users-list">
                        <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                          Blocked accounts ({blockedUsers.length})
                        </div>
                        {blockedUsers.map((id) => (
                          <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', marginBottom: 4 }}>
                            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', color: '#475569' }}>{id}</span>
                            <button type="button" className="msg-mini-btn" onClick={() => handleToggleBlock(id, '')}>Unblock</button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: '0.76rem', marginBottom: 8 }}>
                      <Link to="/legal/acceptable-use" onClick={() => setShowModal(null)} style={{ color: '#075E54', fontWeight: 600 }}>Community Guidelines</Link>
                      <Link to="/legal/terms" onClick={() => setShowModal(null)} style={{ color: '#075E54', fontWeight: 600 }}>Terms</Link>
                      <Link to="/legal/privacy" onClick={() => setShowModal(null)} style={{ color: '#075E54', fontWeight: 600 }}>Privacy Policy</Link>
                      <Link to="/legal/ai-policy" onClick={() => setShowModal(null)} style={{ color: '#075E54', fontWeight: 600 }}>AI Policy</Link>
                    </div>
                    <a
                      href="mailto:saad@sbf-consultancy.net?subject=Ummah%20Sync%20Safety%20Report"
                      style={{ display: 'block', fontSize: '0.76rem', color: '#075E54', fontWeight: 600, marginBottom: 10 }}
                    >
                      Contact the Safety Team
                    </a>
                    <button
                      type="button"
                      data-testid="delete-account-btn"
                      onClick={() => { setDeleteError(''); setShowModal('deleteAccount'); }}
                      style={{ width: '100%', padding: '0.65rem', background: '#fff', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}
                    >
                      Delete Account &amp; Data
                    </button>
                  </div>
                </div>
              </>
            )}

            {showModal === 'zakat' && (
              <>
                <div className="modal-header">
                  <h3>Zakat Calculator &amp; Contribution</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <div className="modal-body">
                  <p style={{ fontSize: '0.88rem', color: '#475569' }}>Calculate 2.5% annual Zakat and coordinate verified Ummah initiatives.</p>
                  <input type="number" className="modal-input" placeholder="Amount (USD)" />
                  <button type="button" className="modal-btn" style={{ width: '100%' }} onClick={() => setShowModal(null)}>Close</button>
                </div>
              </>
            )}

            {showModal === 'consult' && (
              <>
                <div className="modal-header">
                  <h3>Consult SBF Consultancy (Pvt.) Ltd.</h3>
                  <X size={20} style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={() => setShowModal(null)} />
                </div>
                <div className="modal-body">
                  <p style={{ fontSize: '0.88rem', color: '#475569' }}>Enterprise white-label &amp; Shariah-compliant communication strategy.</p>
                  <textarea className="modal-input" rows={4} placeholder="Describe your inquiry..." />
                  <button type="button" className="modal-btn" style={{ width: '100%' }} onClick={() => setShowModal(null)}>Submit Request</button>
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

      <PermissionsWizard
        open={showPermissionsWizard}
        onClose={() => setShowPermissionsWizard(false)}
      />

      <audio ref={remoteAudioRef} autoPlay playsInline />
    </div>
  );
}
