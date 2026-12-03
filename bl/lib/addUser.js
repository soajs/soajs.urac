'use strict';

/**
 * @license
 * Copyright SOAJS All Rights Reserved.
 *
 * Use of this source code is governed by an Apache license that can be
 * found in the LICENSE file at the root of this repository
 */

const lib = {
    "mail": null,
    "generateUsername": require("../../lib/generateUsername.js")
};

let bl = null;
let local = (soajs, inputmaskData, options, cb) => {
    let modelObj = bl.user.mt.getModel(soajs);
    options = {};
    options.mongoCore = modelObj.mongoCore;

    inputmaskData = inputmaskData || {};
    if (!inputmaskData.username) {
        inputmaskData.username = lib.generateUsername();
    }
    bl.user.countUser(soajs, inputmaskData, options, (error, found) => {
        if (error) {
            //close model
            bl.user.mt.closeModel(modelObj);
            return cb(bl.user.handleError(soajs, 602, error), null);
        }
        if (found) {
            //close model
            bl.user.mt.closeModel(modelObj);
            return cb(bl.user.handleError(soajs, 402, null));
        }

        inputmaskData.config = {};

        let doAdd = () => {
            bl.user.add(soajs, inputmaskData, options, (error, userRecord) => {
                if (error) {
                    //close model
                    bl.user.mt.closeModel(modelObj);
                    return cb(error, null);
                }
                if (userRecord.status === "pending") {
                    bl.user.mt.closeModel(modelObj);
                    return cb(null, {
                        id: userRecord._id.toString()
                    });
                } else if (userRecord.status !== "pendingNew") {
                    //close model
                    bl.user.mt.closeModel(modelObj);

                    lib.mail.send(soajs, "addUser", userRecord, null, function (error) {
                        if (error) {
                            soajs.log.info('addUserNotPending: No Mail was sent: ' + error.message);
                        }
                        return cb(null, {
                            id: userRecord._id.toString()
                        });
                    });
                } else {
                    let data = {};
                    data.userId = userRecord._id.toString();
                    data.username = userRecord.username;
                    data.service = "addUser";
                    bl.token.add(soajs, data, options, (error, tokenRecord) => {
                        bl.user.mt.closeModel(modelObj);
                        if (error) {
                            return cb(error, null);
                        }
                        lib.mail.send(soajs, "addUser", userRecord, tokenRecord, function (error) {
                            if (error) {
                                soajs.log.info('addUser: No Mail was sent: ' + error.message);
                            }
                            return cb(null, {
                                id: userRecord._id.toString()
                            });
                        });
                    });
                }
            });
        };

        if (inputmaskData.membership) {
            let membershipConfig = null;
            if (soajs.servicesConfig && soajs.servicesConfig.urac && soajs.servicesConfig.urac.membership) {
                if (soajs.servicesConfig.urac.membership[inputmaskData.membership]) {
                    membershipConfig = soajs.servicesConfig.urac.membership[inputmaskData.membership];
                }
            }
            if (!membershipConfig && soajs.registry && soajs.registry.custom && soajs.registry.custom.urac && soajs.registry.custom.urac.value && soajs.registry.custom.urac.value.membership) {
                if (soajs.registry.custom.urac.value.membership[inputmaskData.membership]) {
                    membershipConfig = soajs.registry.custom.urac.value.membership[inputmaskData.membership];
                }
            }
            if (membershipConfig) {
                if (membershipConfig.groups) {
                    if (Array.isArray(membershipConfig.groups) && membershipConfig.groups.length > 0) {
                        inputmaskData.groups = membershipConfig.groups;
                    } else {
                        soajs.log.warn("Skipping [" + inputmaskData.membership + "] membership setting, groups must be an array of at least one group");
                    }
                }
            } else {
                soajs.log.debug("Skipping [" + inputmaskData.membership + "] membership, unable to find any setting for it");
            }
        }

        if (soajs.tenant.type === "client" && soajs.tenant.main) {
            inputmaskData.tenant = {
                id: soajs.tenant.main.id,
                code: soajs.tenant.main.code
            };
            if (!inputmaskData.config.allowedTenants) {
                inputmaskData.config.allowedTenants = [];
            }
            let allowedTenantObj = {
                "tenant": {
                    "id": soajs.tenant.id,
                    "code": soajs.tenant.code
                }
            };
            if (inputmaskData.groups) {
                allowedTenantObj.groups = inputmaskData.groups;
                inputmaskData.groups = [];
            }

            inputmaskData.config.allowedTenants.push(allowedTenantObj);
        } else if (!inputmaskData.tenant) {
            inputmaskData.tenant = {
                "id": soajs.tenant.id,
                "code": soajs.tenant.code
            };
        } else {
            // a pin is no longer used, it is not stored
            delete inputmaskData.tenant.pin;
        }
        delete inputmaskData.pin;
        doAdd();
    });
};


module.exports = function (_bl) {
    bl = _bl;
    lib.mail = require("../../lib/mail.js")(bl);
    return local;
};
