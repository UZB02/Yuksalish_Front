import { onMounted, ref } from 'vue'
import { schoolsApi } from '@/api/schools.api'
import { useAuthStore } from '@/stores/auth'
import { useBrandingStore } from '@/stores/branding'
import { useSchoolContextStore } from '@/stores/school-context'

/**
 * Joriy maktab nomi (chop etiladigan varaqlar uchun): superadmin tanlagan maktab,
 * maktab admini uchun o'z maktabi; aniqlanmasa ilova nomi.
 */
export function useSchoolName() {
  const auth = useAuthStore()
  const ctx = useSchoolContextStore()
  const branding = useBrandingStore()
  const name = ref('')

  onMounted(async () => {
    name.value = ctx.selectedSchool?.name ?? ''
    const id = auth.isSuperadmin ? ctx.schoolId : auth.user?.schoolId
    if (!name.value && id) {
      try {
        name.value = (await schoolsApi.get(id)).name
      } catch {
        // nom ixtiyoriy
      }
    }
    if (!name.value) name.value = branding.appName
  })
  return name
}
