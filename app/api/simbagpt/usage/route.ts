import { requireUser } from '@/lib/simbagpt/auth'
import { MODEL_LABELS, modelId, priceFor } from '@/lib/simbagpt/models'
import { usageSummary } from '@/lib/simbagpt/usage'

export async function GET() {
  const auth = await requireUser()
  if (auth instanceof Response) return auth
  const models = await Promise.all(
    (['gpt', 'claude'] as const).map(async (k) => ({ key: k, label: MODEL_LABELS[k], id: modelId(k), price: await priceFor(modelId(k)) })),
  )
  return Response.json({ ...(await usageSummary()), models }, { headers: { 'Cache-Control': 'private, no-store' } })
}
