/**
 * Live class chat with Supabase Realtime.
 *  - loads the last 50 messages of the student's class
 *  - subscribes to new rows in `messages` for that class (Realtime "postgres_changes"; RLS still applies,
 *    so private "Ask teacher" messages only reach the sender and the teacher)
 *  - sends by inserting a row (RLS: you can only send as yourself, to your own class)
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { demoTeacherChat, type ChatMessage } from '@/data/mock';
import { ensureStudent } from '@/lib/api';
import { hasSupabase, supabase } from '@/lib/supabase';

type Row = { id: string; sender_id: string; recipient_id: string | null; body: string; created_at: string };
type Person = { name: string; role: string };

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export function useClassChat(privateWithTeacher: boolean, selectedClassId?: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [className, setClassName] = useState<string>('');
  const [teacherName, setTeacherName] = useState<string>('');
  const [pinned, setPinned] = useState<string | null>(null);
  const ctx = useRef<{ uid: string; classId: string; teacherId: string } | null>(null);
  const people = useRef(new Map<string, Person>());
  const rows = useRef<Row[]>([]);

  const toMessage = useCallback((r: Row): ChatMessage => {
    const mine = r.sender_id === ctx.current?.uid;
    const p = people.current.get(r.sender_id) ?? { name: 'Classmate', role: 'student' };
    return {
      id: r.id,
      type: 'msg',
      from: mine ? 'You' : p.name,
      initials: initialsOf(p.name),
      role: mine ? 'me' : p.role === 'teacher' || p.role === 'admin' ? 'teacher' : 'student',
      text: r.body,
    };
  }, []);

  const visible = useCallback(
    (r: Row) => (privateWithTeacher ? r.recipient_id != null : r.recipient_id == null),
    [privateWithTeacher],
  );
  const render = useCallback(() => setMessages(rows.current.filter(visible).map(toMessage)), [visible, toMessage]);

  const loadPeople = async (ids: string[]) => {
    const missing = [...new Set(ids)].filter((id) => !people.current.has(id));
    if (!missing.length) return;
    const { data } = await supabase.from('profiles').select('id, full_name, role').in('id', missing);
    for (const p of data ?? []) people.current.set(p.id, { name: p.full_name ?? 'Classmate', role: p.role });
  };

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      try {
        await ensureStudent();
        const uid = (await supabase.auth.getUser()).data.user!.id;
        const { data: membership } = await supabase
          .from('class_members')
          .select('class_id')
          .eq('student_id', uid)
          .order('joined_at', { ascending: false });
        const mine = (membership ?? []).map((m) => m.class_id);
        const classId = selectedClassId && mine.includes(selectedClassId) ? selectedClassId : mine[0];
        if (!classId) throw new Error('You are not in a class yet');
        const { data: cls } = await supabase.from('classes').select('name, teacher_id').eq('id', classId).single();
        ctx.current = { uid, classId, teacherId: cls?.teacher_id ?? '' };
        if (!cancelled) setClassName(cls?.name ?? '');
        // pinned note: the class's newest open viva (real data, not a fixed message)
        const [{ data: t }, { data: v }] = await Promise.all([
          supabase.from('profiles').select('full_name').eq('id', cls?.teacher_id ?? '').maybeSingle(),
          supabase.from('vivas').select('title, due_at, pass_mark, reward_usdc').eq('class_id', classId).eq('published', true).order('created_at', { ascending: false }).limit(1),
        ]);
        if (!cancelled) {
          setTeacherName(t?.full_name ?? '');
          const nv = v?.[0];
          setPinned(
            nv
              ? `${nv.title}${nv.due_at ? ` closes ${new Date(nv.due_at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : ' is open now'}. Pass mark ${nv.pass_mark}%${Number(nv.reward_usdc) > 0 ? ` · ${Number(nv.reward_usdc)} USDC to each student who passes` : ''}.`
              : null,
          );
        }

        const { data } = await supabase
          .from('messages')
          .select('id, sender_id, recipient_id, body, created_at')
          .eq('class_id', classId)
          .order('created_at', { ascending: false })
          .limit(50);
        rows.current = (data ?? []).reverse(); // (replaces the previous class's messages when switching)
        await loadPeople(rows.current.map((r) => r.sender_id));
        if (!cancelled) render();

        channel = supabase
          .channel(`class-chat:${classId}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `class_id=eq.${classId}` }, async (payload) => {
            const r = payload.new as Row;
            if (rows.current.some((x) => x.id === r.id)) return;
            await loadPeople([r.sender_id]);
            rows.current = [...rows.current, r];
            if (!cancelled) render();
          })
          .subscribe();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
    // reload when the class changes; switching tabs only re-filters (see the effect below)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClassId]);

  useEffect(() => {
    render();
  }, [render]);

  const send = useCallback(
    async (text: string) => {
      const c = ctx.current;
      if (!c) return;
      const { data, error: err } = await supabase
        .from('messages')
        .insert({ class_id: c.classId, sender_id: c.uid, recipient_id: privateWithTeacher ? c.teacherId : null, body: text })
        .select('id, sender_id, recipient_id, body, created_at')
        .single();
      if (err) throw new Error(err.message);
      if (data && !rows.current.some((x) => x.id === data.id)) {
        rows.current = [...rows.current, data as Row];
        render();
      }
    },
    [privateWithTeacher, render],
  );

  return { messages, send, error, className, teacherName, pinned };
}

// ---------- teacher: the class chat + private questions from students ----------

export type Thread = { studentId: string; name: string; last: string; count: number; lastAt: string };

/**
 * Everything the teacher of `classId` may read (RLS): the class chat and private messages to/from them.
 * Live via Realtime. Replies to a student go as a private message (recipient = that student).
 */
export function useTeacherChat(classId: string | null) {
  // demo mode: a sample conversation (hooks below still run in the same order)
  const demo = !hasSupabase;
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  // names for rendering (state) + which ids were already fetched (ref, only touched in async code)
  const [people, setPeople] = useState(new Map<string, Person>());
  const fetched = useRef(new Set<string>());

  const loadPeople = async (ids: string[]) => {
    const missing = [...new Set(ids)].filter((id) => !fetched.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => fetched.current.add(id));
    const { data } = await supabase.from('profiles').select('id, full_name, role').in('id', missing);
    setPeople((cur) => {
      const next = new Map(cur);
      for (const p of data ?? []) next.set(p.id, { name: p.full_name ?? 'Student', role: p.role });
      return next;
    });
  };

  useEffect(() => {
    if (!classId) return;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      try {
        const me = (await supabase.auth.getUser()).data.user?.id ?? null;
        const { data, error: err } = await supabase
          .from('messages')
          .select('id, sender_id, recipient_id, body, created_at')
          .eq('class_id', classId)
          .order('created_at', { ascending: false })
          .limit(200);
        if (err) throw new Error(err.message);
        const list = (data ?? []).reverse();
        await loadPeople(list.flatMap((r) => [r.sender_id, r.recipient_id].filter(Boolean) as string[]));
        if (cancelled) return;
        setUid(me);
        setRows(list);
        channel = supabase
          .channel(`teacher-chat:${classId}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `class_id=eq.${classId}` }, async (payload) => {
            const r = payload.new as Row;
            await loadPeople([r.sender_id]);
            if (!cancelled) setRows((cur) => (cur.some((x) => x.id === r.id) ? cur : [...cur, r]));
          })
          .subscribe();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [classId]);

  const toMessage = (r: Row): ChatMessage => {
    const mine = r.sender_id === uid;
    const p = people.get(r.sender_id) ?? { name: 'Student', role: 'student' };
    return {
      id: r.id,
      type: 'msg',
      from: mine ? 'You' : p.name,
      initials: initialsOf(p.name),
      role: mine ? 'me' : p.role === 'teacher' || p.role === 'admin' ? 'teacher' : 'student',
      text: r.body,
    };
  };

  const classMessages = rows.filter((r) => r.recipient_id == null).map(toMessage);
  const threadMap = new Map<string, Thread>();
  for (const r of rows) {
    if (r.recipient_id == null) continue;
    const studentId = r.sender_id === uid ? r.recipient_id : r.sender_id;
    const t = threadMap.get(studentId) ?? { studentId, name: people.get(studentId)?.name ?? 'Student', last: '', count: 0, lastAt: '' };
    t.last = r.body;
    t.lastAt = r.created_at;
    t.count += 1;
    threadMap.set(studentId, t);
  }
  const threads = [...threadMap.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const threadMessages = (studentId: string) =>
    rows.filter((r) => r.recipient_id != null && (r.sender_id === studentId || r.recipient_id === studentId)).map(toMessage);

  const send = async (text: string, toStudent: string | null) => {
    if (!classId || !uid) return;
    const { data, error: err } = await supabase
      .from('messages')
      .insert({ class_id: classId, sender_id: uid, recipient_id: toStudent, body: text })
      .select('id, sender_id, recipient_id, body, created_at')
      .single();
    if (err) throw new Error(err.message);
    if (data) setRows((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data as Row]));
  };

  if (demo) {
    return {
      classMessages: demoTeacherChat.classMessages as ChatMessage[],
      threads: demoTeacherChat.threads,
      threadMessages: () => demoTeacherChat.thread as ChatMessage[],
      send: async () => {},
      error: null,
    };
  }
  return { classMessages, threads, threadMessages, send, error };
}
