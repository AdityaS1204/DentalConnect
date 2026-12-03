import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const SLIDES = [
  {
    id: '1',
    headline: 'Connect with verified\ndental specialists',
    subtext: 'Find top BDS & MDS specialists for on-site & remote clinical cases.',
  },
  {
    id: '2',
    headline: 'Broadcast live cases\nto top consultants',
    subtext: 'Publish open consultation requests and select your preferred specialist.',
  },
  {
    id: '3',
    headline: 'Expand your specialist\nclinical reach',
    subtext: 'Partner with verified dental clinics and elevate patient care across India.',
  },
];

export default function WelcomeScreen() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');

  // Auto-advance slides every 4.5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const handleRoleSelect = (role: 'clinic' | 'consultant') => {
    if (role === 'clinic') {
      router.push({
        pathname: '/auth/clinic',
        params: { mode: authMode },
      });
    } else {
      router.push({
        pathname: '/auth/consultant',
        params: { mode: authMode },
      });
    }
  };

  const currentSlide = SLIDES[activeSlide];

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Background Hero Image */}
      <View style={styles.imageWrapper}>
        <Image
          source={require('@/assets/images/dental-hero.jpg')}
          style={styles.backgroundImage}
          contentFit="cover"
          priority="high"
        />

        {/* Multi-layered dark gradient mask overlay */}
        <View style={styles.gradientTop} />
        <View style={styles.gradientMiddle} />
        <View style={styles.gradientBottom} />
      </View>

      <SafeAreaView style={styles.safeArea}>
        {/* Top Brand Header */}
        <View style={styles.header}>
          <View style={styles.brandContainer}>
            <View style={styles.brandLogoCircle}>
              {/* Dental Tooth / Cross Icon Mark */}
              <View style={styles.crossVertical} />
              <View style={styles.crossHorizontal} />
            </View>
            <Text style={styles.brandText}>DENTAL CONNECT</Text>
          </View>
          <View style={styles.networkBadge}>
            <View style={styles.networkDot} />
            <Text style={styles.networkBadgeText}>HEALTHCARE NETWORK</Text>
          </View>
        </View>

        {/* Middle Carousel Content */}
        <View style={styles.middleSection}>
          <View style={styles.slideContent}>
            <Text style={styles.slideHeadline}>{currentSlide.headline}</Text>
            <Text style={styles.slideSubtext}>{currentSlide.subtext}</Text>
          </View>

          {/* Carousel Slide Indicators */}
          <View style={styles.dotsRow}>
            {SLIDES.map((slide, index) => {
              const isActive = index === activeSlide;
              return (
                <Pressable
                  key={slide.id}
                  onPress={() => setActiveSlide(index)}
                  style={[styles.dot, isActive ? styles.dotActive : styles.dotInactive]}
                />
              );
            })}
          </View>

          <Text style={styles.marketTagline}>
            India&apos;s verified dental consultation marketplace
          </Text>
        </View>

        {/* Bottom Interactive Role Selection Area */}
        <View style={styles.bottomSection}>
          {/* Mode Selector: Register vs Sign In */}
          <View style={styles.modeSelector}>
            <Pressable
              onPress={() => setAuthMode('signup')}
              style={[
                styles.modeTab,
                authMode === 'signup' && styles.modeTabActive,
              ]}>
              <Text
                style={[
                  styles.modeTabText,
                  authMode === 'signup' && styles.modeTabTextActive,
                ]}>
                New Registration
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setAuthMode('login')}
              style={[
                styles.modeTab,
                authMode === 'login' && styles.modeTabActive,
              ]}>
              <Text
                style={[
                  styles.modeTabText,
                  authMode === 'login' && styles.modeTabTextActive,
                ]}>
                Sign In
              </Text>
            </Pressable>
          </View>

          {/* TWO PRIMARY ROLE OPTIONS (Clinic & Consultant) */}
          <View style={styles.roleButtonsContainer}>
            {/* OPTION 1: Continue as Dental Clinic */}
            <Pressable
              onPress={() => handleRoleSelect('clinic')}
              style={({ pressed }) => [
                styles.roleCard,
                styles.clinicCard,
                pressed && styles.cardPressed,
              ]}>
              <View style={styles.roleCardLeft}>
                <View style={[styles.roleIconBadge, styles.clinicIconBadge]}>
                  {/* Clinic Building Icon */}
                  <Text style={styles.roleEmoji}>🏥</Text>
                </View>
                <View style={styles.roleTextContainer}>
                  <Text style={styles.roleTitle}>
                    {authMode === 'login' ? 'Login as Clinic' : 'Register as Dental Clinic'}
                  </Text>
                  <Text style={styles.roleSubtitle}>
                    Find specialists &amp; broadcast cases
                  </Text>
                </View>
              </View>
              <View style={[styles.arrowBadge, styles.clinicArrowBadge]}>
                <Text style={styles.arrowText}>→</Text>
              </View>
            </Pressable>

            {/* OPTION 2: Continue as Specialist Consultant */}
            <Pressable
              onPress={() => handleRoleSelect('consultant')}
              style={({ pressed }) => [
                styles.roleCard,
                styles.consultantCard,
                pressed && styles.cardPressed,
              ]}>
              <View style={styles.roleCardLeft}>
                <View style={[styles.roleIconBadge, styles.consultantIconBadge]}>
                  {/* Doctor/Specialist Icon */}
                  <Text style={styles.roleEmoji}>👨‍⚕️</Text>
                </View>
                <View style={styles.roleTextContainer}>
                  <Text style={styles.roleTitle}>
                    {authMode === 'login' ? 'Login as Consultant' : 'Register as Consultant'}
                  </Text>
                  <Text style={styles.roleSubtitle}>
                    For BDS/MDS specialists seeking cases
                  </Text>
                </View>
              </View>
              <View style={[styles.arrowBadge, styles.consultantArrowBadge]}>
                <Text style={styles.arrowText}>→</Text>
              </View>
            </Pressable>
          </View>

          {/* Social Sign-in Row (Matching Design Reference) */}
          <View style={styles.socialRow}>
            <Pressable
              onPress={() => handleRoleSelect('clinic')}
              style={({ pressed }) => [styles.socialButton, pressed && styles.cardPressed]}>
              <Text style={styles.appleIcon}></Text>
              <Text style={styles.socialButtonText}>Apple</Text>
            </Pressable>

            <Pressable
              onPress={() => handleRoleSelect('consultant')}
              style={({ pressed }) => [styles.socialButton, pressed && styles.cardPressed]}>
              <View style={styles.googleIconBadge}>
                <Text style={styles.googleIconText}>G</Text>
              </View>
              <Text style={styles.socialButtonText}>Google</Text>
            </Pressable>
          </View>

          {/* Legal / Terms Footnote */}
          <Text style={styles.legalText}>
            By continuing, you accept Dental Connect&apos;s{' '}
            <Text style={styles.legalLink}>Terms of Service</Text> and{' '}
            <Text style={styles.legalLink}>Privacy Policy</Text>.
          </Text>

          {/* Footer Navigation Link */}
          <Pressable
            onPress={() => setAuthMode((prev) => (prev === 'signup' ? 'login' : 'signup'))}
            style={styles.footerLink}>
            <Text style={styles.footerLinkText}>
              {authMode === 'signup' ? (
                <>
                  Already have an account?{' '}
                  <Text style={styles.footerLinkHighlight}>Sign in</Text>
                </>
              ) : (
                <>
                  New to Dental Connect?{' '}
                  <Text style={styles.footerLinkHighlight}>Create an account</Text>
                </>
              )}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050811',
  },
  imageWrapper: {
    ...StyleSheet.absoluteFill,
    height: SCREEN_HEIGHT * 0.65,
  },
  backgroundImage: {
    width: '100%',
    height: '100%',
  },
  gradientTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
    backgroundColor: 'rgba(5, 8, 17, 0.45)',
  },
  gradientMiddle: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.35,
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT * 0.15,
    backgroundColor: 'rgba(5, 8, 17, 0.75)',
  },
  gradientBottom: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.48,
    left: 0,
    right: 0,
    bottom: 0,
    height: SCREEN_HEIGHT * 0.52,
    backgroundColor: '#050811',
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'android' ? 12 : 6,
    paddingBottom: 16,
  },
  header: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandLogoCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
  },
  crossVertical: {
    position: 'absolute',
    width: 4,
    height: 14,
    backgroundColor: '#ffffff',
    borderRadius: 2,
  },
  crossHorizontal: {
    position: 'absolute',
    width: 14,
    height: 4,
    backgroundColor: '#ffffff',
    borderRadius: 2,
  },
  brandText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 3,
  },
  networkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  networkDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  networkBadgeText: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  middleSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 20,
    gap: 14,
  },
  slideContent: {
    alignItems: 'center',
    minHeight: 110,
    justifyContent: 'center',
  },
  slideHeadline: {
    color: '#ffffff',
    fontSize: 27,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 34,
    letterSpacing: -0.3,
  },
  slideSubtext: {
    color: '#cbd5e1',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
    maxWidth: 320,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  dot: {
    height: 5,
    borderRadius: 3,
  },
  dotActive: {
    width: 24,
    backgroundColor: '#ffffff',
  },
  dotInactive: {
    width: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  marketTagline: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  bottomSection: {
    gap: 12,
    paddingBottom: 4,
  },
  modeSelector: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 24,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  modeTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabActive: {
    backgroundColor: '#0284c7',
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  modeTabText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  modeTabTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  roleButtonsContainer: {
    gap: 10,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  clinicCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  consultantCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  cardPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.985 }],
  },
  roleCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
  },
  roleIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clinicIconBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  consultantIconBadge: {
    backgroundColor: 'rgba(52, 211, 153, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.3)',
  },
  roleEmoji: {
    fontSize: 22,
  },
  roleTextContainer: {
    flex: 1,
  },
  roleTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  roleSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  arrowBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clinicArrowBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
  },
  consultantArrowBadge: {
    backgroundColor: 'rgba(52, 211, 153, 0.15)',
  },
  arrowText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  socialRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  socialButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingVertical: 11,
    borderRadius: 14,
  },
  appleIcon: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 20,
  },
  googleIconBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ea4335',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIconText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  socialButtonText: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
  },
  legalText: {
    color: '#64748b',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: 2,
    paddingHorizontal: 8,
  },
  legalLink: {
    color: '#cbd5e1',
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  footerLink: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  footerLinkText: {
    color: '#94a3b8',
    fontSize: 13,
  },
  footerLinkHighlight: {
    color: '#38bdf8',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
