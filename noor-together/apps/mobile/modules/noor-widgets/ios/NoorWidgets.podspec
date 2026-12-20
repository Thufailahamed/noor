Pod::Spec.new do |s|
  s.name           = 'NoorWidgets'
  s.version        = '0.1.0'
  s.summary        = 'NOOR Together widget bridge'
  s.description    = 'Shares authorized widget snapshots and a scoped widget credential with the WidgetKit extension.'
  s.license        = 'UNLICENSED'
  s.author         = 'NOOR Together'
  s.homepage       = 'https://noor.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
