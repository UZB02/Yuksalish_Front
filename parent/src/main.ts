import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { i18n, initLocale } from './i18n'
import { initInstall } from './lib/install'
import { initTheme } from './lib/prefs'
import { bindSessionLost } from './stores/session'
import './style.css'

initTheme()
// beforeinstallprompt router va ilova ishga tushishidan oldin ushlanadi
initInstall()
bindSessionLost(() => {
  if (router.currentRoute.value.name !== 'login') void router.replace('/login')
})

void initLocale().then(() => {
  createApp(App).use(i18n).use(router).mount('#app')
})
