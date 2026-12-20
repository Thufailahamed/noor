Pod::Spec.new do |s|
  s.name           = 'NoorStudio'
  s.version        = '0.1.0'
  s.summary        = 'On-device media composition for NOOR.'
  s.description    = 'Composes approved local recitation and ayah frames into an MP4.'
  s.license        = { :type => 'Proprietary' }
  s.author         = 'NOOR'
  s.homepage       = 'https://noor.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
