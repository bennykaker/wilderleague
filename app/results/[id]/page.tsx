import { notFound } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '../../../lib/supabase/server'
import { getTitle, getRolesForTitle } from '../../data/titles'
import ResultsClient from './ResultsClient'


export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  const { id } = await params

  const authClient = await createServerClient()

  const [{ data: submission, error }, { data: { user } }] = await Promise.all([
    supabase
      .from('submissions')
      .select('id, movie_slug, selections, green_light_score, quality_score, award, scored')
      .eq('id', id)
      .single(),
    authClient.auth.getUser(),
  ])

  if (error || !submission) notFound()

  const [title, roles] = await Promise.all([
    getTitle(submission.movie_slug),
    getRolesForTitle(submission.movie_slug),
  ])

  if (!title) notFound()

  const selections: Record<string, string> = submission.selections ?? {}
  const actorNames = Object.values(selections).filter(Boolean)

  const [{ data: actorRows }, isMemberResult] = await Promise.all([
    supabase.from('actors').select('name, cost, headshot_url').in('name', actorNames),
    user
      ? authClient.from('profiles').select('is_member').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
  ])

  const isMember = (isMemberResult as { data: { is_member?: boolean } | null })?.data?.is_member ?? false

  const costMap: Record<string, number> = {}
  for (const a of actorRows ?? []) costMap[a.name] = a.cost

  const images=new Map((actorRows??[]).map(a=>[a.name,a.headshot_url]))
  const cast = roles
    .filter(r => selections[r.role_name])
    .map(r => ({
      role: r.role_name,
      tier: r.tier ?? 'supporting',
      actor: selections[r.role_name],image:images.get(selections[r.role_name])||'',
      originalActor:r.original_actor||'',originalImage:r.original_actor_image||'',
      cost: costMap[selections[r.role_name]] ?? 0,
    }))

  const spent = cast.reduce((sum, c) => sum + c.cost, 0)

  return (
    <ResultsClient
      submissionId={submission.id}
      movieTitle={title.title}
      movieSlug={submission.movie_slug}
      greenLight={submission.green_light_score ?? 0}
      quality={submission.quality_score ?? 0}
      award={submission.award ?? null}
      cast={cast}
      budget={title.budget}
      spent={spent}
      isMember={isMember}
      scored={submission.scored ?? false}
    />
  )
}
