import { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { User, Phone, MapPin, CreditCard, Shield, Camera, Car, Calendar, CheckCircle2 } from 'lucide-react';
import api from '../lib/axios';

export default function Profile() {
    const { user, checkAuth } = useAuthStore();
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        age: '',
        phone: '',
        address: '',
        license_number: '', // For drivers
        vehicle_type: 'economy', // For drivers
        vehicle_plate: '', // For drivers
        city: '' // For drivers
    });
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    useEffect(() => {
        if (user) {
            setFormData({
                name: user.name || '',
                age: user.age ?? '',
                phone: user.phone || '',
                address: user.address || '',
                license_number: user.driver_profile?.license_number || '',
                vehicle_type: user.driver_profile?.vehicle_type || 'economy',
                vehicle_plate: user.driver_profile?.vehicle_plate || '',
                city: user.driver_profile?.city || ''
            });
        }
    }, [user]);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const fileInputRef = useRef(null);

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) { // 5MB limit
            setMessage({ type: 'error', text: 'Image size should be less than 5MB' });
            return;
        }

        const reader = new FileReader();
        reader.onloadend = async () => {
            const base64String = reader.result;
            setLoading(true);
            try {
                await api.put('users/me', {
                    profile_picture: base64String
                });

                await checkAuth();
                setMessage({ type: 'success', text: 'Profile picture updated successfully!' });
            } catch (error) {
                console.error('Failed to update profile picture:', error);
                setMessage({ type: 'error', text: 'Failed to update profile picture' });
            } finally {
                setLoading(false);
            }
        };
        reader.readAsDataURL(file);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            const payload = {
                name: formData.name,
                phone: formData.phone,
                address: formData.address
            };
            if (!isDriver && formData.age !== '') {
                payload.age = Number(formData.age);
            }
            await api.put('users/me', payload);

            if (isDriver) {
                await api.put('users/me/driver', {
                    vehicle_type: formData.vehicle_type,
                    vehicle_plate: formData.vehicle_plate,
                    city: formData.city
                });
            }

            await checkAuth();
            setMessage({ type: 'success', text: 'Profile updated successfully!' });
            setIsEditing(false);
        } catch (error) {
            console.error('Update failed:', error);
            const errorMsg = error.response?.data?.detail || 'Failed to update profile. Please try again.';
            setMessage({ type: 'error', text: typeof errorMsg === 'object' ? JSON.stringify(errorMsg) : errorMsg });
        } finally {
            setLoading(false);
        }
    };

    if (!user) return <div className="p-8 text-center">Loading profile...</div>;

    const isDriver = user.role === 'driver' || user.role?.value === 'driver';

    return (
        <div className="min-h-screen bg-black text-white p-6">
            <div className="max-w-4xl mx-auto">
                <h1 className="text-3xl font-bold mb-8">My Profile</h1>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {/* Left Column: Profile Picture & Status */}
                    <div className="col-span-1">
                        <div className="card text-center p-6">
                            <div className="relative inline-block mb-4">
                                <div className="w-32 h-32 rounded-full bg-dark-700 flex items-center justify-center mx-auto overflow-hidden border-4 border-dark-600 shadow-lg">
                                    {user.profile_picture ? (
                                        <img src={user.profile_picture} alt="Profile" className="w-full h-full object-cover" />
                                    ) : (
                                        <User className="w-16 h-16 text-gray-400" />
                                    )}
                                </div>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileChange}
                                    className="hidden"
                                    accept="image/*"
                                />
                                <button
                                    onClick={() => fileInputRef.current.click()}
                                    className="absolute bottom-0 right-0 bg-primary-600 text-white p-2 rounded-full shadow-md hover:bg-primary-700 transition-colors"
                                >
                                    <Camera className="w-4 h-4" />
                                </button>
                            </div>
                            <h2 className="text-xl font-bold">{user.name}</h2>
                            <p className="text-gray-400 capitalize">{user.role?.value || user.role}</p>

                            {isDriver && (
                                <div className="mt-4 pt-4 border-t border-dark-700">
                                    <div className="flex items-center justify-center space-x-2 text-yellow-500 font-bold">
                                        <span>★</span>
                                        <span>{user.driver_profile?.rating || '5.0'}</span>
                                    </div>
                                    <p className="text-sm text-gray-500">Driver Rating</p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Column: Details Form */}
                    <div className="col-span-2">
                        <div className="card p-6">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-xl font-bold">Personal Information</h3>
                                {!isEditing && (
                                    <button
                                        onClick={() => setIsEditing(true)}
                                        className="text-primary-600 hover:text-primary-700 font-medium"
                                    >
                                        Edit Profile
                                    </button>
                                )}
                            </div>

                            {message.text && (
                                <div className={`p-4 rounded-lg mb-6 border ${message.type === 'success' ? 'bg-green-900/50 text-green-400 border-green-900' : 'bg-red-900/50 text-red-400 border-red-900'}`}>
                                    {message.text}
                                </div>
                            )}

                            <form onSubmit={handleSubmit} className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-300 mb-2">Full Name</label>
                                        <div className="relative">
                                            <User className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                            <input
                                                type="text"
                                                name="name"
                                                value={formData.name}
                                                onChange={handleChange}
                                                disabled={!isEditing}
                                                className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-dark-900 disabled:text-gray-500 bg-dark-800 text-white"
                                            />
                                        </div>
                                    </div>

                                    {!isDriver && (
                                        <div>
                                            <label className="block text-sm font-medium text-gray-300 mb-2">Age</label>
                                            <div className="relative">
                                                <Calendar className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                                <input
                                                    type="number"
                                                    name="age"
                                                    min={18}
                                                    max={100}
                                                    value={formData.age}
                                                    onChange={handleChange}
                                                    disabled={!isEditing}
                                                    className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-dark-900 disabled:text-gray-500 bg-dark-800 text-white"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-sm font-medium text-gray-300 mb-2">Phone Number</label>
                                        <div className="relative">
                                            <Phone className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                            <input
                                                type="tel"
                                                name="phone"
                                                value={formData.phone}
                                                onChange={handleChange}
                                                disabled={!isEditing}
                                                className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-dark-900 disabled:text-gray-500 bg-dark-800 text-white"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-300 mb-2">Address</label>
                                        <div className="relative">
                                            <MapPin className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                            <input
                                                type="text"
                                                name="address"
                                                value={formData.address}
                                                onChange={handleChange}
                                                disabled={!isEditing}
                                                className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-dark-900 disabled:text-gray-500 bg-dark-800 text-white"
                                                placeholder="Enter your address"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {isDriver && (
                                    <>
                                        <div className="border-t border-dark-700 pt-6">
                                            <h3 className="text-lg font-bold mb-4">Vehicle Details</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-300 mb-2">Vehicle Type</label>
                                                    <div className="relative">
                                                        <Car className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                                        <select
                                                            name="vehicle_type"
                                                            value={formData.vehicle_type}
                                                            onChange={handleChange}
                                                            disabled={!isEditing}
                                                            className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-dark-900 disabled:text-gray-500 bg-dark-800 text-white appearance-none"
                                                        >
                                                            <option value="economy">Economy</option>
                                                            <option value="suv">SUV</option>
                                                            <option value="luxury">Luxury</option>
                                                        </select>
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="block text-sm font-medium text-gray-300 mb-2">Car Number</label>
                                                    <div className="relative">
                                                        <Car className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                                        <input
                                                            type="text"
                                                            name="vehicle_plate"
                                                            value={formData.vehicle_plate}
                                                            onChange={(e) => setFormData({ ...formData, vehicle_plate: e.target.value.toUpperCase() })}
                                                            disabled={!isEditing}
                                                            className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-dark-900 disabled:text-gray-500 bg-dark-800 text-white"
                                                            placeholder="KA01M3532"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="border-t border-dark-700 pt-6">
                                            <h3 className="text-lg font-bold mb-4">Driver Documents</h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-300 mb-2">DRIVING LICENCE NUMBER</label>
                                                    <div className="relative">
                                                        <CreditCard className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                                        <input
                                                            type="text"
                                                            name="license_number"
                                                            value={formData.license_number}
                                                            disabled={true} // Usually can't edit this easily
                                                            className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg bg-dark-900 text-gray-500"
                                                        />
                                                    </div>
                                                </div>

                                                <div>
                                                    <label className="block text-sm font-medium text-gray-300 mb-2">KYC VERIFICATION STATUS</label>
                                                    <div className="relative">
                                                        <Shield className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                                        <input
                                                            type="text"
                                                            value={(user.driver_profile?.kyc_status || 'pending').toUpperCase()}
                                                            disabled={true}
                                                            className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg bg-dark-900 text-gray-400 uppercase"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>


                                        <div className="border-t border-dark-700 pt-6">
                                            <h3 className="text-lg font-bold mb-4">Driver Location</h3>
                                            <div>
                                                <label className="block text-sm font-medium text-gray-300 mb-2">City</label>
                                                <div className="relative">
                                                    <MapPin className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                                                    <select
                                                        name="city"
                                                        value={formData.city}
                                                        onChange={handleChange}
                                                        disabled={!isEditing}
                                                        className="w-full pl-10 pr-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-dark-900 disabled:text-gray-500 bg-dark-800 text-white appearance-none"
                                                    >
                                                        <option value="">Select City</option>
                                                        <option value="Bangalore">Bangalore</option>
                                                        <option value="Hubli">Hubli</option>
                                                        <option value="Goa">Goa</option>
                                                        <option value="Mumbai">Mumbai</option>
                                                        <option value="Delhi">Delhi</option>
                                                        <option value="Hyderabad">Hyderabad</option>
                                                        <option value="Chennai">Chennai</option>
                                                        <option value="Kolkata">Kolkata</option>
                                                    </select>
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                )}

                                <div className="border-t border-dark-700 pt-6">
                                    <h3 className="text-lg font-bold mb-3">Security</h3>
                                    <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                                        <div>
                                            <p className="text-sm font-semibold text-white">Passwordless Phone + 4-Digit OTP</p>
                                            <p className="text-xs text-gray-400 mt-0.5">
                                                Your account is secured via one-time verification codes sent to your registered mobile number. No password stored.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {isEditing && (
                                    <div className="flex justify-end space-x-4 pt-4">
                                        <button
                                            type="button"
                                            onClick={() => setIsEditing(false)}
                                            className="px-6 py-2 border border-dark-600 rounded-lg text-gray-300 hover:bg-dark-700 font-medium"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={loading}
                                            className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium disabled:opacity-50"
                                        >
                                            {loading ? 'Saving...' : 'Save Changes'}
                                        </button>
                                    </div>
                                )}
                            </form>
                        </div>
                    </div>
                </div >
            </div >
        </div >
    );
}
