// In-memory SyncStore that mimics the database constraints the sync relies on:
// unique (user_id, source, external_id) for items/grades and
// unique (user_id, moodle_course_id) for subjects.

import { randomUUID } from "node:crypto"

import type { ExistingMoodleGrade, ExistingMoodleItem, ExistingSubject, MoodleGradeRow, MoodleItemRow } from "@/lib/moodle/mappers"
import type { ConnectionUpdate, NewSubjectRow, SyncConnection, SyncStore } from "@/lib/moodle/sync"
import type { ItemStatus, ItemType } from "@/lib/types"

export interface MemItem {
  id: string
  user_id: string
  source: "moodle" | "manual" | "planner"
  external_id: string | null
  title: string
  type: ItemType
  subject_id: string | null
  start_at: string | null
  end_at: string | null
  all_day: boolean
  description: string | null
  url: string | null
  status: ItemStatus
  user_edited: boolean
  parent_item_id: string | null
}

export interface MemSubject extends ExistingSubject {
  user_id: string
  short_name: string | null
}

export interface MemGrade extends ExistingMoodleGrade {
  user_id: string
  source: "moodle" | "manual"
}

export interface MemConnection extends SyncConnection {
  last_error: string | null
  site_name: string | null
  sync_started_at: string | null
}

export class MemoryStore implements SyncStore {
  connections = new Map<string, MemConnection>()
  subjects: MemSubject[] = []
  items: MemItem[] = []
  grades: MemGrade[] = []

  async getConnection(userId: string) {
    const c = this.connections.get(userId)
    return c ? { ...c } : null
  }

  async acquireLock(userId: string, now: Date, staleBefore: Date) {
    const c = this.connections.get(userId)
    if (!c) return false
    if (c.sync_started_at && new Date(c.sync_started_at).getTime() >= staleBefore.getTime()) return false
    c.sync_started_at = now.toISOString()
    return true
  }

  async finish(userId: string, update: ConnectionUpdate) {
    const c = this.connections.get(userId)
    if (!c) return
    Object.assign(c, update, { sync_started_at: null })
  }

  async listSubjects(userId: string) {
    return this.subjects.filter((s) => s.user_id === userId).map((s) => ({ ...s }))
  }

  async insertSubjects(userId: string, rows: NewSubjectRow[]) {
    const inserted: ExistingSubject[] = []
    for (const row of rows) {
      if (this.subjects.some((s) => s.user_id === userId && s.moodle_course_id === row.moodle_course_id)) continue
      const subject: MemSubject = { id: randomUUID(), user_id: userId, ...row }
      this.subjects.push(subject)
      inserted.push({ ...subject })
    }
    return inserted
  }

  async updateSubject(userId: string, id: string, patch: Partial<MemSubject>) {
    const s = this.subjects.find((x) => x.user_id === userId && x.id === id)
    if (s) Object.assign(s, patch)
  }

  async listMoodleItems(userId: string): Promise<ExistingMoodleItem[]> {
    const parents = new Set(this.items.filter((i) => i.user_id === userId && i.parent_item_id).map((i) => i.parent_item_id))
    return this.items
      .filter((i) => i.user_id === userId && i.source === "moodle")
      .map((i) => ({
        id: i.id,
        external_id: i.external_id ?? "",
        title: i.title,
        type: i.type,
        subject_id: i.subject_id,
        start_at: i.start_at,
        end_at: i.end_at,
        all_day: i.all_day,
        description: i.description,
        url: i.url,
        status: i.status,
        user_edited: i.user_edited,
        has_children: parents.has(i.id),
      }))
  }

  async upsertItems(userId: string, rows: MoodleItemRow[]) {
    const keys = new Set<string>()
    for (const row of rows) {
      const key = `${row.source}|${row.external_id}`
      if (keys.has(key)) throw new Error(`duplicate key in one upsert: ${key}`)
      keys.add(key)
      const existing = this.items.find(
        (i) => i.user_id === userId && i.source === row.source && i.external_id === row.external_id,
      )
      if (existing) Object.assign(existing, row)
      else this.items.push({ id: randomUUID(), user_id: userId, parent_item_id: null, ...row })
    }
  }

  async deleteItems(userId: string, ids: string[]) {
    const remove = new Set(ids)
    // ON DELETE CASCADE for study blocks hanging from a deleted item.
    const cascade = (id: string) => this.items.filter((i) => i.parent_item_id === id).forEach((c) => remove.add(c.id))
    for (const id of [...remove]) cascade(id)
    this.items = this.items.filter((i) => !(i.user_id === userId && remove.has(i.id)))
  }

  async listMoodleGrades(userId: string) {
    return this.grades.filter((g) => g.user_id === userId && g.source === "moodle").map((g) => ({ ...g }))
  }

  async upsertGrades(userId: string, rows: MoodleGradeRow[]) {
    for (const row of rows) {
      const existing = this.grades.find(
        (g) => g.user_id === userId && g.source === row.source && g.external_id === row.external_id,
      )
      if (existing) Object.assign(existing, row)
      else this.grades.push({ id: randomUUID(), user_id: userId, ...row })
    }
  }

  async deleteGrades(userId: string, ids: string[]) {
    const remove = new Set(ids)
    this.grades = this.grades.filter((g) => !(g.user_id === userId && remove.has(g.id)))
  }

  item(externalId: string): MemItem | undefined {
    return this.items.find((i) => i.external_id === externalId)
  }
}
