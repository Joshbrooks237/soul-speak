import { useEffect, useState } from 'react'
import { Mark } from '../components/Mark'
import { Wordmark } from '../components/Wordmark'

export function About() {
  const [version, setVersion] = useState('0.1.0')
  useEffect(() => {
    void window.soulspeak.getVersion().then(setVersion)
  }, [])

  return (
    <div className="page about-page">
      <Mark size={72} />
      <Wordmark size="md" />
      <p className="lede">A listening room made for Soul Speak.</p>
      <p>
        Soul Speak is Jordan Brooks, an electronic artist living in Los Angeles.
        The room takes its night colors from All Systems Flow: sodium light on a dark path, and a white geometric mark.
      </p>
      <p>His hobbies include calculus, thermodynamics, beef jerky, and LOVE.</p>
      <p className="splash-love">Made with love.</p>
      <p className="quiet">Version {version}. Your files stay on this computer. Nothing in the library is uploaded.</p>
    </div>
  )
}
