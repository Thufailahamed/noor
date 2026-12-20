Pod::Spec.new do |s|
  s.name = 'Lulu'
  s.version = '1.0.0'
  s.summary = 'Device-only voice and touch feedback'
  s.description = s.summary
  s.license = 'Proprietary'
  s.author = 'NOOR'
  s.homepage = 'https://noor.app'
  s.source = { :path => '.' }
  s.platforms = { :ios => '16.4' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
