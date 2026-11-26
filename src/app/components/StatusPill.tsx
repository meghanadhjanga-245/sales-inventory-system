import type { OrderStatus } from '../lib/api'
import { statusLabel, statusTone } from '../lib/format'
import { Pill } from './ui'

export function StatusPill({ status }: { status: OrderStatus }) {
  return <Pill tone={statusTone[status]}>{statusLabel[status]}</Pill>
}
