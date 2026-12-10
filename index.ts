import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import App from './src/App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures Expo-specific initialization runs correctly in both Expo Go and native builds.
registerRootComponent(App);
