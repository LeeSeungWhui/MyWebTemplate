// Task dates use the device's time zone. Run every test where the UTC and local days differ.
module.exports = () => {
  process.env.TZ = 'Asia/Seoul';
};
