const { DataTypes } = require('sequelize');
const { sequelize } = require('../database');

const File = sequelize.define('File', {
});

module.exports = File;