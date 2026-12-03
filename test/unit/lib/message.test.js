"use strict";

const helper = require("../../helper.js");
const message = helper.requireModule('./lib/message.js');
const twilio = require('twilio');
const assert = require('assert');

// lib/message.js through the twilio client, with only its HTTP request replaced
describe("Unit test for: lib - message", () => {
	let request = null;
	let test = null;
	let sent = null;
	let answer = null;
	let soajs = {
		"servicesConfig": {
			"sms": {
				"from": "15550002",
				"twilio": {
					"accountSid": "AC00000000000000000000000000000000",
					"authToken": "token"
				}
			},
			"urac": {
				"sms": {
					"code": {
						"content": "Your code is {{code}}",
						"mediaUrl": "https://example.com/a.png"
					}
				}
			}
		}
	};

	before(() => {
		request = twilio.RequestClient.prototype.request;
		twilio.RequestClient.prototype.request = function (opts) {
			sent.push(opts);
			return Promise.resolve(answer);
		};
		test = process.env.SOAJS_TEST;
		delete process.env.SOAJS_TEST;
	});
	after(() => {
		twilio.RequestClient.prototype.request = request;
		if (test !== undefined) {
			process.env.SOAJS_TEST = test;
		}
	});
	beforeEach(() => {
		sent = [];
		answer = {"statusCode": 201, "body": {"sid": "SM123", "status": "queued"}, "headers": {}};
	});

	it("sends the SMS and answers its sid", (done) => {
		message.send(soajs, "code", {"phone": "15550001"}, {"code": "1234"}, (error, data) => {
			assert.ifError(error);
			assert.strictEqual(data.sid, "SM123");
			assert.strictEqual(sent.length, 1);
			assert.strictEqual(sent[0].method, "post");
			assert.strictEqual(sent[0].uri, "https://api.twilio.com/2010-04-01/Accounts/AC00000000000000000000000000000000/Messages.json");
			assert.deepStrictEqual(sent[0].data, {
				"To": "15550001",
				"From": "15550002",
				"Body": "Your code is 1234",
				"MediaUrl": "https://example.com/a.png"
			});
			done();
		});
	});

	it("answers twilio's error", (done) => {
		answer = {"statusCode": 400, "body": {"code": 21211, "message": "Invalid 'To' Phone Number", "status": 400}, "headers": {}};
		message.send(soajs, "code", {"phone": "15550001"}, {"code": "1234"}, (error, data) => {
			assert.ok(error);
			assert.strictEqual(error.status, 400);
			assert.strictEqual(error.code, 21211);
			assert.ok(data);
			done();
		});
	});
});
