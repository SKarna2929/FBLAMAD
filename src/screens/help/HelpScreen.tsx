import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { Card } from '@/components/Card';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen, ScreenHeader } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { bubbleFor } from '@/logic/avatar';
import type { AvatarBubble } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { useToastStore } from '@/stores/toastStore';
import { useTourStore } from '@/stores/tourStore';
import { features } from '@/config/features';
import { useTheme } from '@/theme/theme';

/**
 * Permanent Help screen: maps every part of the FBLA prompt to the feature that covers it and
 * where to find it in the app — the "correlation explained in the instructions".
 */
interface Item {
  keyword: string;
  feature: string;
  detail: string;
  where: string;
  icon: keyof typeof Ionicons.glyphMap;
  bubble: AvatarBubble;
}

const ITEMS: Item[] = [
  {
    keyword: 'Guided tour',
    feature: 'Guided tour · first-visit tips',
    detail: 'After you sign up, a short tour shows you around. The first time you open each screen, a few tips dim everything else and play a tiny demo of what that part does. Skip any time.',
    where: 'Help & features → Take the tour',
    icon: 'sparkles-outline',
    bubble: 'mint',
  },
  {
    keyword: 'Planning (AI)',
    feature: 'Trip Copilot',
    detail: 'Describe your dream trip — type it or dictate with the keyboard mic — or take a 60-second quiz. Copilot ranks real places and drafts every day around your budget, pace, needs and travel times. It runs on your phone, privately.',
    where: 'Plan → Trip Copilot',
    icon: 'sparkles',
    bubble: 'lilac',
  },
  {
    keyword: 'Anywhere on Earth',
    feature: 'Destination search with photos',
    detail: 'Search any city, island, country or national park. New trips get a swipe deck of real, famous places nearby — with photos.',
    where: 'Trips → New trip',
    icon: 'earth',
    bubble: 'sky',
  },
  {
    keyword: 'Collaboration',
    feature: 'Swipe to Shape + Consensus Map',
    detail: 'Everyone swipes privately (yes / no / must-do) and gets two vetoes. Only group totals are shown, with an equity meter so quieter travelers still get their must-dos.',
    where: 'Plan → Group deck',
    icon: 'heart',
    bubble: 'bubblegum',
  },
  {
    keyword: 'Communication',
    feature: 'Trip Feed + Ghost Prevention',
    detail: 'The organizer pins one announcement; anyone posts updates. Questions can carry a deadline — silent members are opted out automatically so the group can move on.',
    where: 'Feed → Messages · deadline pills',
    icon: 'megaphone',
    bubble: 'lilac',
  },
  {
    keyword: 'Safety',
    feature: 'Report, block and delete',
    detail: 'Press and hold any message or Story Board post, or tap the three dots on a story, to report it or block its author. Blocking hides everything they post, and they aren’t told. You can delete your account and data at any time.',
    where: 'Feed · Story Board · Profile → Blocked people · Delete account',
    icon: 'shield-checkmark',
    bubble: 'mint',
  },
  {
    keyword: 'Scheduling',
    feature: 'Itinerary that can’t be impossible',
    detail: 'Matched cards become ideas to schedule. The app blocks dates outside the trip, overlapping plans and impossible travel times, and shows the ripple effect of a cancellation.',
    where: 'Plan',
    icon: 'calendar',
    bubble: 'sunbeam',
  },
  {
    keyword: 'Budgeting',
    feature: 'Trip cards · Quiet Budget · Expenses · Settle Up',
    detail: 'Swipe between three cards: your share, the crew’s total and what you paid. Tap one to turn it over. Freeze your card and Atlas checks with you before you add an expense. Hide amounts, then hold a card to peek. Set a private limit — the group only sees a shared comfort zone. Snap a receipt and the exact total fills in (read on your phone, never uploaded). Split bills equally, by percent or by item; scan a bill’s QR to join it. Settle Up needs at most N−1 payments.',
    where: 'Budget · Add expense → Scan a receipt',
    icon: 'wallet',
    bubble: 'mint',
  },
  {
    keyword: 'Travel booking',
    feature: 'Booking: flights, stays, saved',
    detail: 'Each trip has a booking section: Explore, Flights, Stays and Saved. Tap the search field to find flights one step at a time. Browse stays as a list or on a map of prices. Tap the heart to save favourites; Add to plan shares a choice with the crew. (Sample listings in this demo: nothing is booked or paid.)',
    where: 'A trip → Getting there · Where you’ll stay',
    icon: 'airplane',
    bubble: 'sky',
  },
  {
    keyword: 'Organization',
    feature: 'Packing list + booking details',
    detail: 'One shared checklist with assignees and a progress ring. Hotels and transport keep check-in times, confirmation codes and addresses in one place.',
    where: 'Feed → Checklist · itinerary items',
    icon: 'checkbox',
    bubble: 'peach',
  },
  {
    keyword: 'Trip management',
    feature: 'Trips, roles, invite codes',
    detail: 'Create a trip, share a 6-character code, and manage travelers. Organizers edit details, remove members, set Trip Burn and close the deck.',
    where: 'Trips → a trip → ⚙',
    icon: 'map',
    bubble: 'sky',
  },
  {
    keyword: 'Planning through completion',
    feature: 'Dream → Plan → Go → Remember',
    detail: 'Each trip changes with the calendar: swipe while dreaming, schedule while planning, follow today’s plan on the go, then relive the Story Board and settle up.',
    where: 'Trips → Your trips (All / Upcoming / Ongoing / Past)',
    icon: 'git-commit',
    bubble: 'sand',
  },
  {
    keyword: 'Important information',
    feature: 'Pinned news · booking details · offline',
    detail: 'Everything is stored on your phone first, so it opens instantly — even in airplane mode. The banner tells you what’s still waiting to sync.',
    where: 'Everywhere',
    icon: 'information-circle',
    bubble: 'cloud',
  },
  {
    keyword: 'Accessibility',
    feature: 'Easy mode + display settings',
    detail: 'Easy mode turns on larger text, bigger buttons, stronger contrast and calmer motion in one tap. Each can also be chosen alone, plus text size and haptics. Works with VoiceOver and TalkBack, and colour is never the only signal.',
    where: 'Profile → Display & accessibility',
    icon: 'accessibility',
    bubble: 'mint',
  },
  {
    keyword: 'AI import',
    feature: 'Places from links, plans from bookings',
    detail: 'Paste a link from TikTok, Instagram, YouTube or the web and Atlas works out the exact place, then asks before adding it to the deck. Paste a flight or hotel confirmation, or pick a screenshot or PDF, and it lands on the plan. Privacy: the link’s text or the confirmation is sent to an AI (Anthropic’s Claude) to be read, after you agree. Atlas doesn’t keep it and saves only what you tick. Needs an online account; up to 30 imports a day.',
    where: 'Plan → Deck → From a link · Plan → Schedule → Import a flight or hotel booking',
    icon: 'sparkles',
    bubble: 'cloud',
  },
  {
    keyword: 'Social media',
    feature: 'Stories, hearts, Instagram, TikTok, WhatsApp and X',
    detail: 'Home shows your crew’s week as stories: tap to watch, love one, or reply in the group chat. The bell lists what everyone did. Only people on your trips see any of it. Share a recap card straight into the Instagram Stories composer, or to TikTok through the share sheet. Send trip invites and recaps straight into WhatsApp or X — the message is ready, you just tap Send. Paste a TikTok, Instagram, YouTube or web link to add its place to the swipe deck.',
    where: 'Trips → stories and bell · A past trip → Share recap · Trip page → Invite code · Group deck → From a link',
    icon: 'logo-instagram',
    bubble: 'night',
  },
];

const STEPS = [
  ['Create or join', 'Make a trip and share its code, or join with a friend’s code.'],
  ['Shape it together', 'Swipe the deck, set a private budget, and add your needs.'],
  ['Lock it in', 'The organizer closes the deck; schedule the matches, add where you’ll stay, and set deadlines.'],
  ['Go & remember', 'Log expenses, post memories, share the recap, settle up.'],
];

export default function HelpScreen({ navigation }: RootScreenProps<'Help'>) {
  const { colors, type } = useTheme();
  const replay = () => {
    useTourStore.getState().replayIntro();
    navigation.navigate('Tabs', { screen: 'Trips' });
  };
  const showAll = () => {
    useTourStore.getState().showAllAgain();
    useToastStore.getState().show('Tips are back on', { tone: 'success' });
  };
  return (
    <Screen ambient="top">
      <TopBar title="How it works" />
      <ScreenHeader overline="Atlas" title="Plan it. Bring the crew. Go together." subtitle="A group trip planner that fixes the four ways group trips go wrong: the loudest voice wins, money gets awkward, someone ghosts, and the memories scatter." />

      <Card style={{ marginBottom: 16 }}>
        <Text accessibilityRole="header" style={[type.h3, { color: colors.text }]}>
          Take the tour
        </Text>
        <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>A 30-second look around the app, or bring back the tips on every screen.</Text>
        <View style={{ gap: 10, marginTop: 14 }}>
          <PrimaryButton label="Replay the tour" icon="play-outline" onPress={replay} />
          <PrimaryButton label="Show all tips again" icon="bulb-outline" variant="secondary" onPress={showAll} />
        </View>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        {STEPS.map(([title, body], i) => (
          <View key={title} style={{ flexDirection: 'row', marginTop: i ? 14 : 0 }}>
            <View style={[styles.num, { backgroundColor: colors.accentSoft }]}>
              <Text style={[type.label, { color: colors.text }]}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[type.h3, { color: colors.text }]}>{title}</Text>
              <Text style={[type.bodySm, { color: colors.subtle, marginTop: 2 }]}>{body}</Text>
            </View>
          </View>
        ))}
      </Card>

      {ITEMS.filter((h) => features.booking || h.keyword !== 'Travel booking').map((h) => {
        const [c0, c1] = bubbleFor(h.bubble).colors;
        return (
          <Card key={h.keyword} style={{ marginBottom: 12 }}>
            <View style={styles.row}>
              <LinearGradient colors={[c0, c1]} style={styles.icon}>
                <Ionicons name={h.icon} size={22} color="#111214" accessibilityElementsHidden />
              </LinearGradient>
              <View style={{ marginLeft: 16, flex: 1 }}>
                <Text style={[type.overline, { color: colors.accentText }]}>{h.keyword}</Text>
                <Text style={[type.h3, { color: colors.text, marginTop: 4 }]}>{h.feature}</Text>
                <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>{h.detail}</Text>
                <Text style={[type.caption, { color: colors.text, marginTop: 8 }]}>📍 {h.where}</Text>
              </View>
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
