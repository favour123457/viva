/**
 * Live class chat with Supabase Realtime.
 *  - loads the last 50 messages of the student's class
 *  - subscribes to new rows in `messages` for that class (Realtime "postgres_changes"; RLS still applies,
 *    so private "Ask teacher" messages only reach the sender and the teacher)
 *  - sends by inserting a row (RLS: you can only send as yourself, to your own class)
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ChatMessage } from '@/data/mock';
import { me } from '@/data/mock';
import { ensureStudent } from '@/lib/api';
import { supabase } from '@/lib/supabase';

type Row = { id: string; sender_id: string; recipient_id: string | null; body: string; created_at: string };
type Person = { name: string; role: string };

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export function useClassChat(privateWithTeacher: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [className, setClassName] = useState<string>('');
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
        await ensureStudent(me.name);
        const uid = (await supabase.auth.getUser()).data.user!.id;
        const { data: membership } = await supabase.from('class_members').select('class_id').eq('student_id', uid).limit(1);
        const classId = membership?.[0]?.class_id;
        if (!classId) throw new Error('You are not in a class yet');
        const { data: cls } = await supabase.from('classes').select('name, teacher_id').eq('id', classId).single();
        ctx.current = { uid, classId, teacherId: cls?.teacher_id ?? '' };
        if (!cancelled) setClassName(cls?.name ?? '');

        const { data } = await supabase
          .from('messages')
          .select('id, sender_id, recipient_id, body, created_at')
          .eq('class_id', classId)
          .order('created_at', { ascending: false })
          .limit(50);
        rows.current = (data ?? []).reverse();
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
    // load once; switching tabs only re-filters (see the effect below)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  return { messages, send, error, className };
}
