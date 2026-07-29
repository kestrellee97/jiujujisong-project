Page({
  data: {
    diceCount: 3,
    diceList: [],
    isShaking: false,
    showResult: false,
    totalValue: 0,
    diceValues: [],
    diceText: ""
  },

  onLoad() {
    this.initDiceList();
    this.startAccelerometer();
  },

  onUnload() {
    this.stopAccelerometer();
  },

  initDiceList() {
    const diceList = Array.from({ length: this.data.diceCount }, (_, index) => ({
      id: index,
      value: 1,
      rotateX: 0,
      rotateY: 0,
      isRolling: false
    }));
    this.setData({
      diceList,
      showResult: false,
      totalValue: 0,
      diceValues: [],
      diceText: ""
    });
  },

  selectDiceCount(event) {
    const count = Number(event.currentTarget.dataset.count || 3);
    this.setData({
      diceCount: count,
      showResult: false
    });
    this.initDiceList();
  },

  startShake() {
    if (this.data.isShaking) return;

    const results = Array.from({ length: this.data.diceCount }, () => Math.floor(Math.random() * 6) + 1);
    const total = results.reduce((sum, value) => sum + value, 0);
    const rollingDiceList = results.map((value, index) => ({
      id: index,
      value,
      rotateX: 0,
      rotateY: 0,
      isRolling: true
    }));

    this.setData({
      isShaking: true,
      diceList: rollingDiceList,
      showResult: false,
      totalValue: 0,
      diceValues: [],
      diceText: ""
    });

    if (wx.vibrateShort) {
      wx.vibrateShort({ type: "heavy" });
    }

    setTimeout(() => {
      const finalDiceList = results.map((value, index) => {
        const rotation = this.getRotationForValue(value);
        return {
          id: index,
          value,
          rotateX: rotation.rotateX,
          rotateY: rotation.rotateY,
          isRolling: false
        };
      });

      this.setData({
        isShaking: false,
        diceList: finalDiceList,
        showResult: true,
        totalValue: total,
        diceValues: results,
        diceText: results.join(" + ")
      });

      if (wx.vibrateShort) {
        wx.vibrateShort({ type: "light" });
      }
    }, 1500);
  },

  getRotationForValue(value) {
    const rotations = {
      1: { rotateX: 0, rotateY: 0 },
      2: { rotateX: 0, rotateY: 180 },
      3: { rotateX: 0, rotateY: -90 },
      4: { rotateX: 0, rotateY: 90 },
      5: { rotateX: -90, rotateY: 0 },
      6: { rotateX: 90, rotateY: 0 }
    };
    return rotations[value] || rotations[1];
  },

  startAccelerometer() {
    if (!wx.startAccelerometer || !wx.onAccelerometerChange) return;

    let lastX = 0;
    let lastY = 0;
    let lastZ = 0;
    let lastUpdate = Date.now();
    const shakeThreshold = 800;

    wx.startAccelerometer({ interval: "game" });

    this.accelerometerHandler = (res) => {
      const currentTime = Date.now();
      if (currentTime - lastUpdate < 100) return;

      const diffTime = currentTime - lastUpdate;
      lastUpdate = currentTime;
      const speed = Math.abs(res.x + res.y + res.z - lastX - lastY - lastZ) / diffTime * 10000;

      if (speed > shakeThreshold && !this.data.isShaking) {
        this.startShake();
      }

      lastX = res.x;
      lastY = res.y;
      lastZ = res.z;
    };

    wx.onAccelerometerChange(this.accelerometerHandler);
  },

  stopAccelerometer() {
    if (wx.offAccelerometerChange && this.accelerometerHandler) {
      wx.offAccelerometerChange(this.accelerometerHandler);
    }
    if (wx.stopAccelerometer) {
      wx.stopAccelerometer();
    }
  },

  onShareAppMessage() {
    const { totalValue, diceValues, diceCount } = this.data;
    return {
      title: diceValues.length
        ? `我摇了${diceCount}颗骰子，${diceValues.join("+")}=${totalValue}点`
        : "酒局骰子",
      path: "/pages/shake-dice/index"
    };
  }
});
