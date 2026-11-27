// Mock data used until Supabase + Solana are wired in.
// Every screen reads from here, so swapping to real data later only touches this layer.

export type Role = 'student' | 'teacher' | 'admin';

export const me = {
  name: 'Ada Okafor',
  initials: 'AO',
  wallet: '4fGh…k8Ln',
  points: 1250,
  usdc: 12.5,
  level: 4,
  levelName: 'Scholar',
  xp: 640,
  xpNext: 1000,
  vivasPassed: 12,
  badges: 7,
  classRank: 3,
};

export const school = { name: 'Greenfield College', wallet: 'GrnF…c0Ll', treasuryUsdc: 1240, pointsToIssue: 48000 };

export const nextViva = {
  id: 'bio201-respiration',
  title: 'Biology 201 · Cellular respiration',
  className: 'SS2 Gold',
  teacher: 'Mrs Bello',
  due: 'Fri 29 Nov',
  minutes: 5,
  passMark: 70,
  rewardUsdc: 5,
  topics: ['Glycolysis', 'Krebs cycle', 'Electron transport chain', 'ATP yield'],
};

export const lastResult = {
  vivaTitle: nextViva.title,
  score: 82,
  passed: true,
  breakdown: [
    { label: 'Accuracy', value: 88 },
    { label: 'Depth', value: 76 },
    { label: 'Clarity', value: 81 },
  ],
  feedback: 'Strong on the electron transport chain. Revise what the Krebs cycle produces per glucose molecule.',
  rewardUsdc: 5,
  points: 120,
  badge: 'Respiration Pro',
  recordAddress: '7xKp…9fQ2',
  transcriptHash: 'a3f9…c21e',
  date: '26 Nov 2026',
};

export const transcript = [
  { who: 'examiner' as const, text: 'You said glycolysis makes ATP. Why does the cell still need oxygen afterwards?' },
  { who: 'student' as const, text: 'Because oxygen is the final electron acceptor in the electron transport chain, so without it…' },
];

export const classmates = [
  { initials: 'TA', name: 'Tunde' },
  { initials: 'CE', name: 'Chioma' },
  { initials: 'IB', name: 'Ibrahim' },
];

export const activity = [
  { kind: 'points' as const, title: 'Top scorer reward · Mrs Bello', when: 'Today', amount: '+200' },
  { kind: 'usdc' as const, title: 'Biology 201 pool', when: 'Yesterday', amount: '+5 USDC' },
  { kind: 'sent' as const, title: 'To Chioma · past questions', when: 'Mon', amount: '−30' },
];

export const leaderboard = [
  { rank: 1, initials: 'TA', name: 'Tunde', points: 2480 },
  { rank: 2, initials: 'CE', name: 'Chioma', points: 2140 },
  { rank: 3, initials: 'AO', name: 'You', points: 1250, me: true },
  { rank: 4, initials: 'IB', name: 'Ibrahim Musa', points: 1190 },
  { rank: 5, initials: 'FN', name: 'Favour Nwosu', points: 1060 },
  { rank: 6, initials: 'KA', name: 'Kemi Adeyemi', points: 980 },
  { rank: 7, initials: 'DE', name: 'David Eze', points: 910 },
  { rank: 8, initials: 'ZY', name: 'Zainab Yusuf', points: 870 },
];

export const badges = [
  { name: 'First viva', earned: true },
  { name: '7-day streak', earned: true },
  { name: 'Perfect 100', earned: false },
  { name: 'Respiration Pro', earned: true },
  { name: 'Helper (tipped 5×)', earned: true },
  { name: 'Top 3 in class', earned: true },
  { name: 'Chemistry Ace', earned: false },
  { name: 'Quick thinker', earned: true },
  { name: 'School champion', earned: false },
];

export type ChatMessage =
  | { id: string; type: 'msg'; from: string; initials: string; role: 'student' | 'teacher' | 'me'; text: string; file?: string }
  | { id: string; type: 'event'; text: string };

export const chat: ChatMessage[] = [
  { id: '1', type: 'msg', from: 'Tunde', initials: 'TA', role: 'student', text: 'Uploaded my Krebs cycle summary for anyone revising', file: 'krebs-cycle-notes.pdf' },
  { id: '2', type: 'event', text: 'You tipped Tunde 50 points' },
  { id: '3', type: 'msg', from: 'You', initials: 'AO', role: 'me', text: 'This saved me! Does the viva ask about ATP totals?' },
  { id: '4', type: 'msg', from: 'Mrs Bello', initials: 'MB', role: 'teacher', text: 'Yes. Be ready to explain where the ATP comes from, not just the number.' },
];

export const scheduleDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w, i) => ({ w, n: 23 + i }));

export const scheduleItems = [
  { time: '08:00', title: 'Biology · Respiration', sub: 'Mrs Bello · Lab 2' },
  { time: '10:30', title: 'Chemistry practice viva', sub: 'Ungraded · earns XP only', tag: 'Practice' },
  { time: '14:00', title: 'Study group', sub: 'SS2 Gold class chat · 6 going', link: 'chat' as const },
  { time: '18:00', title: 'Biology 201 viva closes', sub: 'Not taken yet · tap to start', tag: '5 USDC', link: 'viva' as const, highlight: true },
];

export const classResults = [
  { initials: 'TA', name: 'Tunde Adebayo', status: 'Passed · on-chain', tone: 'ok' as const, score: 94 },
  { initials: 'CE', name: 'Chioma Eze', status: 'Passed · on-chain', tone: 'ok' as const, score: 89 },
  { initials: 'AO', name: 'Ada Okafor', status: 'Passed · on-chain', tone: 'ok' as const, score: 82 },
  { initials: 'DE', name: 'David Eze', status: 'AI unsure · review', tone: 'warn' as const, score: 68 },
  { initials: 'ZY', name: 'Zainab Yusuf', status: 'Retake allowed', tone: 'bad' as const, score: 54 },
];

export const staff = [
  { initials: 'MB', name: 'Mrs Bello', sub: 'Biology · 3 classes', role: 'Teacher' },
  { initials: 'EO', name: 'Mr Okon', sub: 'Chemistry · 2 classes', role: 'Teacher' },
  { initials: 'SA', name: 'Ms Adeyemi', sub: 'Invite sent', role: 'Pending' },
];

export const permissions: { action: string; admin: string; teacher: string; student: string }[] = [
  { action: 'Add teachers', admin: 'Yes', teacher: 'No', student: 'No' },
  { action: 'Fund pools', admin: 'Yes', teacher: 'Limit', student: 'No' },
  { action: 'Create vivas', admin: 'Yes', teacher: 'Yes', student: 'No' },
  { action: 'Override scores', admin: 'No', teacher: 'Yes', student: 'No' },
  { action: 'Take vivas', admin: 'No', teacher: 'No', student: 'Yes' },
];
