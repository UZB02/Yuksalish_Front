import { reactive, ref } from 'vue'
import type {
  AdmissionEvent,
  EventCreatePayload,
  EventPatchPayload,
  EventType,
} from '@/api/admissionEvents.api'
import { isoToTashkentLocal, tashkentToIso } from '@/utils/events'

export interface SlotRow {
  /** `datetime-local` (Tashkent) */
  at: string
  capacity: string
}

export interface EventFormState {
  type: EventType
  title: string
  startsAt: string
  endsAt: string
  place: string
  note: string
  /** Faqat ochiq eshiklar kunida (umumiy sig'im); bo'sh = cheklanmagan */
  capacity: string
  slots: SlotRow[]
  targetGrades: number[]
}

export type SlotError = 'time' | 'capacity' | 'duplicate'
export interface EventFormErrors {
  title?: 'required'
  startsAt?: 'required'
  endsAt?: 'order'
  capacity?: 'number'
  /** Slot indeksi -> xato */
  slots: Record<number, SlotError>
}

const blank = (): EventFormState => ({
  type: 'open_day',
  title: '',
  startsAt: '',
  endsAt: '',
  place: '',
  note: '',
  capacity: '',
  slots: [],
  targetGrades: [],
})

const isPosInt = (v: string, max: number) => /^\d+$/.test(v.trim()) && +v >= 1 && +v <= max

/** "+ Tadbir" / tahrirlash formasi: holat, tekshiruv (slotlar) va backend payload'i */
export function useEventForm() {
  const form = reactive<EventFormState>(blank())
  const errors = ref<EventFormErrors>({ slots: {} })

  function reset(type: EventType = 'open_day') {
    Object.assign(form, blank(), { type })
    errors.value = { slots: {} }
  }

  function fromEvent(e: AdmissionEvent) {
    Object.assign(form, {
      type: e.type,
      title: e.title,
      startsAt: isoToTashkentLocal(e.startsAt),
      endsAt: isoToTashkentLocal(e.endsAt),
      place: e.place,
      note: e.note,
      capacity: e.type === 'open_day' && e.capacity ? String(e.capacity) : '',
      slots: e.slots.map((s) => ({ at: isoToTashkentLocal(s.at), capacity: String(s.capacity) })),
      targetGrades: [...e.targetGrades],
    })
    errors.value = { slots: {} }
  }

  const usesSlots = () => form.type !== 'open_day'

  function addSlot() {
    const last = form.slots[form.slots.length - 1]
    let at = form.startsAt
    if (last?.at) {
      const iso = tashkentToIso(last.at)
      if (iso)
        at = isoToTashkentLocal(new Date(new Date(iso).getTime() + 30 * 60_000).toISOString())
    }
    form.slots.push({ at, capacity: last?.capacity || '8' })
  }

  function removeSlot(i: number) {
    form.slots.splice(i, 1)
  }

  function toggleGrade(g: number) {
    const i = form.targetGrades.indexOf(g)
    if (i >= 0) form.targetGrades.splice(i, 1)
    else form.targetGrades.push(g)
  }

  function validate(): boolean {
    const e: EventFormErrors = { slots: {} }
    if (form.title.trim().length < 2) e.title = 'required'
    const s = tashkentToIso(form.startsAt)
    if (!s) e.startsAt = 'required'
    const en = form.endsAt ? tashkentToIso(form.endsAt) : null
    if (form.endsAt && (!en || (s && new Date(en) <= new Date(s)))) e.endsAt = 'order'
    if (!usesSlots() && form.capacity.trim() !== '' && !isPosInt(form.capacity, 100_000)) {
      e.capacity = 'number'
    }
    if (usesSlots()) {
      const seen = new Set<string>()
      form.slots.forEach((row, i) => {
        const iso = tashkentToIso(row.at)
        if (!iso) e.slots[i] = 'time'
        else if (!isPosInt(row.capacity, 10_000)) e.slots[i] = 'capacity'
        else if (seen.has(iso)) e.slots[i] = 'duplicate'
        else seen.add(iso)
      })
    }
    errors.value = e
    return !e.title && !e.startsAt && !e.endsAt && !e.capacity && Object.keys(e.slots).length === 0
  }

  function common() {
    const slots = usesSlots()
      ? form.slots.map((r) => ({ at: tashkentToIso(r.at)!, capacity: Number(r.capacity) }))
      : []
    return {
      title: form.title.trim(),
      startsAt: tashkentToIso(form.startsAt)!,
      place: form.place.trim(),
      note: form.note.trim(),
      slots,
      targetGrades: [...form.targetGrades].sort((a, b) => a - b),
    }
  }

  const capacityOf = () =>
    !usesSlots() && form.capacity.trim() !== '' ? Number(form.capacity) : null

  function toCreatePayload(): EventCreatePayload {
    return {
      type: form.type,
      ...common(),
      endsAt: form.endsAt ? tashkentToIso(form.endsAt) : null,
      capacity: capacityOf(),
    }
  }

  /** Tur o'zgarmaydi: PATCH da `type` yuborilmaydi */
  function toPatchPayload(): EventPatchPayload {
    return {
      ...common(),
      endsAt: form.endsAt ? tashkentToIso(form.endsAt) : null,
      capacity: capacityOf(),
    }
  }

  return {
    form,
    errors,
    reset,
    fromEvent,
    addSlot,
    removeSlot,
    toggleGrade,
    validate,
    toCreatePayload,
    toPatchPayload,
  }
}
