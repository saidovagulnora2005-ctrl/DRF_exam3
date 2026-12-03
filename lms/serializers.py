from .models import *
from rest_framework import serializers


class CategorySerialzier(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'


class CourseSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = '__all__'
        read_only_fields = ['creator', 'status']


class AdminCourseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    creator_name = serializers.CharField(source='creator.username', read_only=True)
    creator_email = serializers.EmailField(source='creator.email', read_only=True)

    class Meta:
        model = Course
        fields = [
            'id', 'title', 'description', 'category_name', 'creator_name',
            'creator_email', 'price', 'status', 'is_active', 'created_at',
        ]


class AdminCourseModerationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = ['status', 'is_active']


class ResourseSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Resourse
        fields = '__all__'


class ReviewSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = '__all__'


class PurchaseSerializer(serializers.Serializer):
    course_title = serializers.CharField()
