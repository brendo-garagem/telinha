-- Desktop playback policy: mirrored USB, with RAD reserved for Chrome.
local lutils = require ("linking-utils")
local combined_name = "h2002_spedioo"
local rad_address = "CAB49650578D"

SimpleEventHook {
  name = "linking/desktop-audio-routing",
  before = "linking/find-defined-target",
  interests = {
    EventInterest { Constraint { "event.type", "=", "select-target" } },
  },
  execute = function (event)
    local source, om, si, props, flags, target =
        lutils:unwrap_select_target_event (event)
    if target then return end
    -- Keep each microphone branch aimed at its physical source.
    if tostring(props["audio.routing.internal"]) == "true" then return end
    if props["media.class"] == "Stream/Input/Audio" then
      -- Preserve screen/system-audio capture rather than replacing it with mics.
      if tostring(props["stream.capture.sink"]) == "true" or
          tostring(props["stream.monitor"]) == "true" then return end
      for candidate in om:iterate { type = "SiLinkable" } do
        local p = candidate.properties
        if p["media.class"] == "Audio/Source" and
            p["node.name"] == "auto_microphone" and lutils.canLink(props, candidate) then
          flags.has_defined_target = true
          flags.has_node_defined_target = false
          flags.can_passthrough = false
          event:set_data("target", candidate)
          return
        end
      end
      event:stop_processing()
      return
    end
    if props["media.class"] ~= "Stream/Output/Audio" then return end
    -- Leave the combine module's own branches aimed at their physical sinks.
    if tostring(props["audio.routing.internal"]) == "true" then return end
    local node = si:get_associated_proxy ("node")
    -- YouTube Kids has its own output selector; respect its explicit target.
    local app_id = node:get_property ("application.id") or ""
    if app_id == "local.youtube-kids" or app_id == "local.youtube-kids.test" then return end
    local binary = node:get_property ("application.process.binary") or ""
    local app = node:get_property ("application.name") or ""
    local chrome = binary:match ("([^/]+)$") == "chrome" or app == "Google Chrome"
    local combined, rad
    for candidate in om:iterate { type = "SiLinkable" } do
      local p = candidate.properties
      if p["media.class"] == "Audio/Sink" and lutils.canLink(props, candidate) then
        if p["node.name"] == combined_name then combined = candidate end
        local name = p["node.name"] or ""
        local address_name = name:gsub("[^%w]", ""):upper()
        if name:match("^bluez_output[%.%_]") and
            not name:match("^bluez_output_internal") and
            address_name:find(rad_address, 1, true) then
          rad = candidate
        end
      end
    end
    target = (chrome and rad) or combined
    if target then
      flags.has_defined_target = true
      flags.has_node_defined_target = false
      flags.can_passthrough = false
      event:set_data ("target", target)
    else
      -- Never let another application fall through to the reserved RAD.
      event:stop_processing ()
    end
  end,
}:register ()
