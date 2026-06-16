const { Cam } = require("onvif")

new Cam({
  hostname: "IP_กล้อง",
  username: "USER",
  password: "PASS",
  port: 80
}, function(err) {

  if (err) {
    console.error(err)
    return
  }

  console.log("Connected")
  console.log(this.hostname)
  console.log(this.uri)
})