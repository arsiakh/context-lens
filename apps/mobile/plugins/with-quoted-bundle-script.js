const { withXcodeProject } = require("expo/config-plugins");

// Expo's iOS template executes an unquoted command substitution. A space in
// the resolved checkout path splits the script name before the shell runs it.
module.exports = function withQuotedBundleScript(config) {
  return withXcodeProject(config, (config) => {
    const phases = config.modResults.hash.project.objects.PBXShellScriptBuildPhase;
    for (const phase of Object.values(phases)) {
      if (!phase.shellScript?.includes("react-native-xcode.sh")) continue;
      const script = JSON.parse(phase.shellScript);
      const quoted = script.replace(/^(`[^`\n]+\/scripts\/react-native-xcode\.sh'"`)$/m, '"$1"');
      if (quoted !== script) phase.shellScript = JSON.stringify(quoted);
    }
    return config;
  });
};
