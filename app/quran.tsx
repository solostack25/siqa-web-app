// siqa.us/quran: Learn Quran. Opened from Home, Prayer times, the profile menu and the
// desktop sidebar, and from Siqa Home on the Siqa tablet / TV box (?device=1).
import { useLocalSearchParams } from 'expo-router';
import { QuranApp } from '../components/quran/QuranApp';
import { DesktopShell } from '../components/DesktopShell';
export default function QuranPage() {
  const { device } = useLocalSearchParams<{ device?: string }>();
  // On a computer, keep the sidebar so the rest of Siqa stays one click away.
  // The tablet and TV box keep the full-screen version.
  if (device) return <QuranApp />;
  return <DesktopShell><QuranApp /></DesktopShell>;
}
