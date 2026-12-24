import Theme from 'vitepress/theme';
import '@fortawesome/fontawesome-free/css/fontawesome.css';
import '@fortawesome/fontawesome-free/css/regular.css';
import '@fortawesome/fontawesome-free/css/solid.css';
import './styles/base.css';
import './styles/vars.css';
import 'floating-vue/dist/style.css';
import FloatingVue from 'floating-vue';
import FeaturePage from './components/FeaturePage.vue';
import InstallPage from './components/InstallPage.vue';
import RoundcubeLogin from './components/RoundcubeLogin.vue';
import SiliconDashboard from './components/SiliconDashboard.vue';
import SiliconLogin from './components/SiliconLogin.vue';

export default {
	...Theme,
	enhanceApp({ app }) {
		app.use(FloatingVue);
		app.component('FeaturePage', FeaturePage);
		app.component('InstallPage', InstallPage);
		app.component('RoundcubeLogin', RoundcubeLogin);
		app.component('SiliconDashboard', SiliconDashboard);
		app.component('SiliconLogin', SiliconLogin);
	},
};
