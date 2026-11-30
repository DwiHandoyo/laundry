import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native'
import { Button, HelperText, Text, TextInput } from 'react-native-paper'
import { useRouter } from 'expo-router'
import { errorMessage } from '@/lib/api'
import { id } from '@/lib/i18n'
import { useAuthStore } from '@/store/auth'

export default function RegisterScreen() {
  const router = useRouter()
  const register = useAuthStore((state) => state.register)
  const [organizationName, setOrganizationName] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const canSubmit =
    organizationName.trim() !== '' && name.trim() !== '' && email.trim() !== '' && password.length >= 8

  const submit = async () => {
    setLoading(true)
    setError('')
    try {
      await register({
        organizationName: organizationName.trim(),
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        password,
      })
      router.replace('/(tabs)')
    } catch (cause) {
      setError(errorMessage(cause, id.auth.registerFailed))
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text variant="headlineMedium" style={styles.title}>{id.auth.registerTitle}</Text>
        <Text variant="bodyMedium" style={styles.subtitle}>{id.auth.registerSubtitle}</Text>
        <TextInput label={id.auth.organizationName} value={organizationName} onChangeText={setOrganizationName} />
        <TextInput label={id.auth.yourName} value={name} onChangeText={setName} />
        <TextInput
          label={id.auth.email}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput label={id.auth.phoneOptional} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <TextInput label={id.auth.passwordHint} value={password} onChangeText={setPassword} secureTextEntry />
        <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
        <Button mode="contained" loading={loading} disabled={loading || !canSubmit} onPress={submit}>
          {id.auth.register}
        </Button>
        <Button onPress={() => router.replace('/login')} disabled={loading}>{id.auth.haveAccount}</Button>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { textAlign: 'center' },
  subtitle: { textAlign: 'center', color: '#666', marginBottom: 8 },
})
