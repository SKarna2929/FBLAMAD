import { readFileSync } from 'fs';
import { join } from 'path';

import { StackRouter } from '@react-navigation/routers';

const nav = readFileSync(join(__dirname, '../src/navigation/RootNavigator.tsx'), 'utf8');
const names = (jsx: string) => [...jsx.matchAll(/<Stack\.Screen name="(\w+)"/g)].map((m) => m[1]);
const [signedIn, signedOut] = nav.split('{signedIn ? (')[1].split(') : (').map(names);

describe('the intro is the first thing signed-out people see', () => {
  const router = StackRouter({});
  const params = { routeParamList: {}, routeGetIdList: {}, routeKeyChanges: [] };

  test('no fixed first screen, which would go stale after signing in or out', () => {
    expect(nav).not.toMatch(/initialRouteName=/);
  });

  test('when the app opens signed out', () => {
    expect(router.getInitialState({ routeNames: signedOut, ...params }).routes.map((r) => r.name)).toEqual(['Onboarding']);
  });

  test('after signing out, and signing in still goes to the tabs', () => {
    const inside = router.getInitialState({ routeNames: signedIn, ...params });
    expect(inside.routes.map((r) => r.name)).toEqual(['Tabs']);
    const out = router.getStateForRouteNamesChange(inside, { routeNames: signedOut, ...params });
    expect(out.routes.map((r) => r.name)).toEqual(['Onboarding']);
    expect(router.getStateForRouteNamesChange(out, { routeNames: signedIn, ...params }).routes.map((r) => r.name)).toEqual(['Tabs']);
  });
});
