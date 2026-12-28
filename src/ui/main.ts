import '@fontsource-variable/inter'
import '@fontsource-variable/literata'
import { createApp } from 'vue'
import App from './App.vue'
import { watchFaults } from './lib/faults'
import { vMenu } from './lib/menu'
import './style.css'

const app = createApp(App).directive('menu', vMenu)
watchFaults(app)
app.mount('#app')
